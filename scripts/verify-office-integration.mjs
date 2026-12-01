// Read-only local diagnostic. Reuses an existing active admin session; never logs credentials.
import nextEnv from "@next/env";
const { loadEnvConfig } = nextEnv;
import { MongoClient } from "mongodb";
import { createHmac, randomUUID } from "node:crypto";
import fs from "node:fs";
import ts from "typescript";
import Module from "node:module";
import { fileURLToPath } from "node:url";
loadEnvConfig(process.cwd());
(async () => {
  const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 6000 });
  try {
    console.log("SPRING_API_URL:", process.env.SPRING_API_URL || "MISSING");
    const db = client.db(process.env.MONGODB_DB || "binhlaig_office");
    const user = await db.collection("user").findOne({ email: process.env.OFFICE_ADMIN_EMAIL?.trim().toLowerCase() });
    if (!user) throw new Error("No configured admin account found");
    const session = await db.collection("session").findOne({ userId: { $in: [user._id, String(user._id), user.id].filter(Boolean) }, expiresAt: { $gt: new Date() } }, { sort: { updatedAt: -1 } });
    if (!session) throw new Error("No active admin session found; sign in normally first");
    const signed = encodeURIComponent(session.token + "." + createHmac("sha256", process.env.BETTER_AUTH_SECRET).update(session.token).digest("base64"));
    const headers = { cookie: "better-auth.session_token=" + signed };
    const origin = process.env.BETTER_AUTH_URL || "http://localhost:3000";
    const auth = await fetch(origin + "/api/auth/get-session?disableCookieCache=true", { headers });
    const verified = await auth.json();
    console.log("Better Auth status:", auth.status, "verified admin session:", verified?.user?.email === user.email);
    if (verified?.user?.email !== user.email) throw new Error("Existing Better Auth session was not verified");
    const api = process.env.SPRING_API_URL;
    if (!api || !["localhost", "127.0.0.1"].includes(new URL(api).hostname)) throw new Error("Diagnostic requires a local Spring backend");
    // Exercise the actual server signer after database-backed Better Auth verification.
    const source = fs.readFileSync("lib/sheet-token.ts", "utf8").replace('import "server-only";', "");
    const filename = fileURLToPath(import.meta.url);
    const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const tokenModule = new Module(filename); tokenModule._compile(compiled, filename);
    const token = tokenModule.exports.issueSheetToken(verified);
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url"));
    const sign = (payload, key = Buffer.from(process.env.OFFICE_JWT_SECRET_BASE64, "base64")) => {
      const input = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url") + "." + Buffer.from(JSON.stringify(payload)).toString("base64url");
      return input + "." + createHmac("sha256", key).update(input).digest("base64url");
    };
    async function check(label, path, credential, expected) {
      const response = await fetch(api + path, { headers: { "X-Request-ID": randomUUID(), ...(credential ? { Authorization: "Bearer " + credential } : {}) } });
      const chain = response.headers.get("X-Office-Security-Chain") === "sheet" ? "sheet" : "unreported";
      console.log(label + ":", response.status, "expected:", expected, "chain:", chain);
      if (response.status !== expected) throw new Error("Security verification returned an unexpected status");
      return response;
    }
    await check("Unauthenticated Sheet", "/api/sheet/workbooks", null, 401);
    const list = await check("Valid Office JWT", "/api/sheet/workbooks", token, 200);
    const page = await list.json();
    console.log("Actual Spring workbook page:", Array.isArray(page.content), "records:", page.content?.length);
    const wrongKey = Buffer.alloc(32, 17);
    await check("Wrong signature", "/api/sheet/workbooks", sign(claims, wrongKey), 401);
    await check("Wrong issuer", "/api/sheet/workbooks", sign({ ...claims, iss: "incorrect" }), 401);
    await check("Wrong audience", "/api/sheet/workbooks", sign({ ...claims, aud: "incorrect" }), 401);
    await check("Future issued-at", "/api/sheet/workbooks", sign({ ...claims, iat: claims.iat + 60 }), 401);
    await check("Expired Office JWT", "/api/sheet/workbooks", sign({ ...claims, iat: claims.iat - 120, exp: claims.iat - 60 }), 401);
    await check("Excessive lifetime", "/api/sheet/workbooks", sign({ ...claims, exp: claims.iat + 901 }), 401);
    await check("Missing subject", "/api/sheet/workbooks", sign({ ...claims, sub: undefined }), 401);
    // Test all POS types even with a valid Office-key signature: type isolation still holds.
    for (const type of ["USER", "STAFF", "SUPER_ADMIN"]) await check("POS type " + type, "/api/sheet/workbooks", sign({ ...claims, type }), 401);
    // Also test actual independently configured POS-key signatures against the Sheet chain.
    const backendEnv = Object.fromEntries(fs.readFileSync("../pos_project/backend_spring_boot/spring_pos_api/.env", "utf8").split(/\r?\n/).filter(line => /^[A-Z_]+=/.test(line)).map(line => { const i = line.indexOf("="); return [line.slice(0, i), line.slice(i + 1).trim().replace(/^["']|["']$/g, "")]; }));
    const posEncoded = backendEnv.APP_JWT_SECRET || backendEnv.JWT_SECRET;
    if (!posEncoded) throw new Error("Local POS signing configuration unavailable for isolation check");
    const posKey = Buffer.from(posEncoded, "base64");
    console.log("Office key independent of POS key:", !posKey.equals(Buffer.from(process.env.OFFICE_JWT_SECRET_BASE64, "base64")));
    for (const type of ["USER", "STAFF", "SUPER_ADMIN"]) await check("POS-key JWT " + type, "/api/sheet/workbooks", sign({ sub: "1", type, iat: claims.iat, exp: claims.exp }, posKey), 401);
    await check("Office JWT on POS API", "/api/me", token, 401);
    await check("Office JWT on Staff API", "/api/staff/list", token, 401);
    await check("Office JWT on Factory API", "/api/factory/costings", token, 401);
    const proxy = await fetch(origin + "/api/workbooks", { headers });
    const data = await proxy.json();
    console.log("Workbook proxy status:", proxy.status, "error code:", data.error || "none", "actual records:", Array.isArray(data.content) ? data.content.length : "not loaded");
    if (typeof data.message === "string") console.log("Frontend error:", data.message);
    if (proxy.status !== 200 || !Array.isArray(data.content)) throw new Error("Authenticated workbook proxy did not return an actual page");
    const dashboard = await fetch(origin + "/office", { headers });
    const html = await dashboard.text();
    const loaded = html.includes("cloud workbook") && !html.includes("Could not load cloud workbooks");
    console.log("Dashboard status:", dashboard.status, "actual cloud list rendered:", loaded);
    if (!loaded) throw new Error("Dashboard did not render the actual cloud list");
    for (const path of ["/", "/sheets"]) {
      const publicPage = await fetch(origin + path);
      console.log("Public route " + path + ":", publicPage.status);
      if (publicPage.status !== 200) throw new Error("Public editor route failed");
    }
  } catch (error) {
    console.log("Integration diagnostic failed:", ["No configured admin account found", "No active admin session found; sign in normally first", "Existing Better Auth session was not verified", "Security verification returned an unexpected status", "Local POS signing configuration unavailable for isolation check", "Authenticated workbook proxy did not return an actual page", "Dashboard did not render the actual cloud list", "Public editor route failed"].includes(error.message) ? error.message : "Database or local frontend is unavailable");
    process.exitCode = 1;
  } finally { await client.close(); }
})();
