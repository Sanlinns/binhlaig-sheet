import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
import ts from 'typescript';
import { EventEmitter } from 'node:events';

function load(file, imports, context = vm.createContext({ console, Map, process: { env: { MONGODB_URI: 'mongodb://test', OFFICE_ADMIN_EMAIL: 'admin@example.com', NODE_ENV: 'production' } } })) {
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  const run = vm.runInContext(`(function(require,exports){${source}\n})`, context);
  run(name => { if (name === 'server-only') return {}; if (!(name in imports)) throw new Error('Unmocked import: ' + name); return imports[name]; }, exports);
  return exports;
}

function harness() {
  let release;
  let failure = false;
  let created = 0;
  let connects = 0;
  let closes = 0;
  const logs = [];
  const context = vm.createContext({ console, Map, process: { env: { MONGODB_URI: 'mongodb://test', OFFICE_ADMIN_EMAIL: 'admin@example.com', NODE_ENV: 'production' } } });
  class MongoClient extends EventEmitter {
    constructor() { super(); this.id = ++created; }
    async connect() { connects++; await new Promise(resolve => { release = resolve; }); if (failure) throw new Error('temporary failure'); return this; }
    async close() { closes++; this.emit('topologyClosed'); }
    db(name) { return { client: this, name }; }
  }
  const mongodb = load('lib/mongodb.ts', { mongodb: { MongoClient }, './mongo-diagnostics': { logDatabaseError: (...args) => logs.push(args) } }, context);
  return { mongodb, context, release: () => release(), fail: value => { failure = value; }, stats: () => ({ created, connects, closes }) };
}

test('production shares one client and one concurrent initialization across module copies', async () => {
  const h = harness();
  const secondBundle = load('lib/mongodb.ts', { mongodb: { MongoClient: class { constructor() { throw new Error('Client must be shared'); } } }, './mongo-diagnostics': { logDatabaseError() {} } }, h.context);
  const requests = Array.from({ length: 30 }, (_, index) => (index % 2 ? secondBundle : h.mongodb).getMongoClient());
  assert.deepEqual(h.stats(), { created: 1, connects: 1, closes: 0 });
  h.release();
  const clients = await Promise.all(requests);
  assert.ok(clients.every(client => client === clients[0]));
  const again = h.mongodb.getMongoClient(); h.release();
  assert.equal(await again, clients[0]);
  assert.equal(h.stats().created, 1);
});

test('all failed waiters reject, failed generation closes, next concurrent requests recover', async () => {
  const h = harness(); h.fail(true);
  const pending = Promise.allSettled(Array.from({ length: 20 }, () => h.mongodb.getMongoClient()));
  h.release();
  assert.ok((await pending).every(result => result.status === 'rejected'));
  assert.equal(h.stats().closes, 1);
  h.fail(false);
  const retry = Array.from({ length: 20 }, () => h.mongodb.getMongoClient()); h.release();
  const clients = await Promise.all(retry);
  assert.ok(clients.every(client => client.id === 2));
  assert.deepEqual(h.stats(), { created: 2, connects: 2, closes: 1 });
});

test('auth initializes after connection; adapter database/client match; replacement retires old auth', async () => {
  const h = harness(); let builds = 0; let config;
  const auth = load('lib/auth.ts', {
    'better-auth': { betterAuth: options => { builds++; config = options; return { $context: Promise.resolve({}), api: { getSession: async () => ({ user: { id: 'admin', email: 'admin@example.com' } }) } }; } },
    '@better-auth/mongo-adapter': { mongodbAdapter: (db, options) => { assert.equal(db.client, options.client); assert.equal(db.name, 'binhlaig_office'); assert.equal(options.transaction, false); return {}; } },
    'better-auth/api': { APIError: Error, createAuthMiddleware: callback => callback },
    '@/lib/mongodb': h.mongodb,
    '@/lib/mongo-diagnostics': { logDatabaseError() {} },
  }, h.context);
  const pending = Array.from({ length: 20 }, () => auth.getAuth());
  assert.equal(builds, 0); h.release();
  const instances = await Promise.all(pending);
  assert.equal(builds, 1); assert.ok(instances.every(value => value === instances[0]));
  assert.equal((await instances[0].api.getSession()).user.id, 'admin');
  assert.equal(config.emailAndPassword.disableSignUp, true);
  assert.equal(auth.isOfficeAdmin(' ADMIN@EXAMPLE.COM '), true);
  await assert.rejects(config.hooks.before({ path: '/sign-up/email', body: { email: 'admin@example.com' } }));
  h.fail(true); const failed = auth.getAuth(); h.release(); await assert.rejects(failed);
  h.fail(false); const retry = auth.getAuth(); h.release(); const recovered = await retry;
  assert.notEqual(recovered, instances[0]); assert.equal(builds, 2);
  const connected = h.mongodb.getMongoClient(); h.release();
  (await connected).emit('topologyClosed');
  const reopened = auth.getAuth(); h.release();
  assert.notEqual(await reopened, recovered);
  assert.equal(builds, 3, 'reconnecting the same client must rebuild adapter index state');
});

test('Office authorization fails closed on validation error and preserves unauthenticated/unauthorized redirects', async () => {
  let session = null; let fail = false;
  class DatabaseUnavailableError extends Error {}
  const access = load('lib/edition-access.ts', {
    'next/headers': { headers: async () => ({}) },
    'next/navigation': { redirect: path => { throw new Error('REDIRECT:' + path); } },
    '@/lib/auth': { getAuth: async () => ({ api: { getSession: async () => { if (fail) throw new Error('offline'); return session; } } }), isOfficeAdmin: email => email === 'admin@example.com' },
    '@/lib/mongo-diagnostics': { DatabaseUnavailableError, logDatabaseError() {} },
  });
  await assert.rejects(access.requireOfficeEdition(), /REDIRECT:\/sign-in$/);
  session = { user: { id: 'other', email: 'other@example.com' } };
  await assert.rejects(access.requireOfficeEdition(), /error=unauthorized/);
  session = { user: { id: 'admin', email: 'admin@example.com' } };
  assert.equal(await access.requireOfficeEdition(), session);
  fail = true;
  await assert.rejects(access.requireOfficeEdition(), DatabaseUnavailableError);
});

test('diagnostics classify nested per-server failures without leaking raw text', () => {
  const diagnostics = load('lib/mongo-diagnostics.ts', {});
  for (const [code, message, category] of [[18, 'bad auth', 'authentication'], [13, 'unauthorized', 'database-permissions'], ['ENOTFOUND', 'querySrv', 'dns'], ['ERR_TLS_CERT_ALTNAME_INVALID', 'certificate', 'tls'], [undefined, 'Topology is closed', 'closed-topology'], ['ETIMEDOUT', 'timed out', 'network-or-ip-access']]) {
    const result = diagnostics.describeDatabaseError({ name: 'MongoServerSelectionError', message: 'selection timed out', reason: { servers: new Map([['secret-host', { error: { code, message: message + ' mongodb://password cookie jwt SECRET' } }]]) } });
    assert.equal(result.servers[0].error.category, category);
    assert.doesNotMatch(JSON.stringify(result), /password|cookie|jwt|SECRET|secret-host/);
  }
});
