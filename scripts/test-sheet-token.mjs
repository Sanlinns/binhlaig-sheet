import assert from "node:assert/strict";
import { test } from "node:test";
import { createHmac, randomBytes } from "node:crypto";
import ts from "typescript";
import fs from "node:fs";
import Module from "node:module";
import { fileURLToPath } from "node:url";
const filename = fileURLToPath(import.meta.url);
const source = fs.readFileSync("lib/sheet-token.ts", "utf8").replace('import "server-only";', "");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const mod = new Module(filename); mod._compile(compiled, filename);
const { issueSheetToken, OfficeConfigurationError } = mod.exports;
test("Office JWT matches the backend HS256 contract and rejects invalid configuration", () => {
  const names = ["OFFICE_JWT_SECRET_BASE64", "OFFICE_JWT_ISSUER", "OFFICE_JWT_AUDIENCE"];
  const previous = names.map(name => process.env[name]);
  try {
    const key = randomBytes(32);
    process.env.OFFICE_JWT_SECRET_BASE64 = key.toString("base64");
    delete process.env.OFFICE_JWT_ISSUER; delete process.env.OFFICE_JWT_AUDIENCE;
    const session = { user: { id: "verified-better-auth-user" } };
    const token = issueSheetToken(session);
    const [header, payload, signature] = token.split(".");
    assert.equal(JSON.parse(Buffer.from(header, "base64url")).alg, "HS256");
    const claims = JSON.parse(Buffer.from(payload, "base64url"));
    assert.equal(claims.sub, session.user.id);
    assert.equal(claims.type, "OFFICE");
    assert.equal(claims.iss, "binhlaig-office");
    assert.equal(claims.aud, "binhlaig-sheet-api");
    assert.equal(claims.exp - claims.iat, 120);
    assert.ok(claims.iat <= Math.floor(Date.now() / 1000));
    assert.equal(signature, createHmac("sha256", key).update(header + "." + payload).digest("base64url"));
    assert.notEqual(signature, createHmac("sha256", process.env.OFFICE_JWT_SECRET_BASE64).update(header + "." + payload).digest("base64url"));
    process.env.OFFICE_JWT_AUDIENCE = " ";
    assert.throws(() => issueSheetToken(session), OfficeConfigurationError);
    delete process.env.OFFICE_JWT_AUDIENCE;
    for (const invalid of ["", "not-base64", Buffer.alloc(16).toString("base64")]) {
      process.env.OFFICE_JWT_SECRET_BASE64 = invalid;
      assert.throws(() => issueSheetToken(session), OfficeConfigurationError);
    }
  } finally { names.forEach((name, index) => { if (previous[index] === undefined) delete process.env[name]; else process.env[name] = previous[index]; }); }
});
