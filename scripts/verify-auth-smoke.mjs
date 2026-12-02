// Read-only smoke check using an existing admin session; never prints cookies or tokens.
import nextEnv from '@next/env';
import { MongoClient } from 'mongodb';
import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
nextEnv.loadEnvConfig(process.cwd());
const origin = process.argv[2] || 'http://localhost:3100';
if (!['localhost', '127.0.0.1'].includes(new URL(origin).hostname)) throw new Error('Use a local production server for this check');
const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
try {
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || 'binhlaig_office');
  const user = await db.collection('user').findOne({ email: process.env.OFFICE_ADMIN_EMAIL?.trim().toLowerCase() });
  assert.ok(user, 'No configured admin user');
  const session = await db.collection('session').findOne({ userId: { $in: [user._id, String(user._id)] }, expiresAt: { $gt: new Date() } }, { sort: { updatedAt: -1 } });
  assert.ok(session, 'Sign in normally first: no active admin session');
  const signed = encodeURIComponent(session.token + '.' + createHmac('sha256', process.env.BETTER_AUTH_SECRET).update(session.token).digest('base64'));
  const headers = { cookie: `better-auth.session_token=${signed}; __Secure-better-auth.session_token=${signed}` };
  const checks = await Promise.all(Array.from({ length: 20 }, async () => {
    const response = await fetch(origin + '/api/auth/get-session?disableCookieCache=true', { headers });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data?.user?.email, user.email);
  }));
  console.log(`PASS: ${checks.length} concurrent database-backed session requests with existing session`);
  const office = await fetch(origin + '/office', { headers });
  const html = await office.text();
  assert.equal(office.status, 200);
  assert.ok(!html.includes('Office temporarily unavailable') && !html.includes('NEXT_REDIRECT') && html.includes('Business Edition'), 'Office must render authorized content');
  console.log('PASS: authorized Office page');
  const anonymous = await fetch(origin + '/api/auth/get-session?disableCookieCache=true');
  assert.equal(await anonymous.json(), null);
  const denied = await fetch(origin + '/office', { redirect: 'manual' });
  const deniedHtml = await denied.text();
  assert.ok(denied.status === 307 || deniedHtml.includes('NEXT_REDIRECT'), 'Anonymous Office must redirect');
  console.log('PASS: anonymous session is null and Office redirects');
  for (const path of ['/', '/sheets']) {
    assert.equal((await fetch(origin + path)).status, 200);
  }
  console.log('PASS: Free Edition and spreadsheet routes');
} catch {
  console.error('FAIL: live auth smoke check (details withheld to protect session data).');
  process.exitCode = 1;
} finally { await client.close(); }
