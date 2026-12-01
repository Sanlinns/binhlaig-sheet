import "server-only";
import { createHmac } from "node:crypto";
import type { verifyOfficeSession } from "@/lib/session";

export class OfficeConfigurationError extends Error {}

// Only server callers with a database-verified Office session may mint tokens.
export function issueSheetToken(session: Awaited<ReturnType<typeof verifyOfficeSession>>) {
  const encoded = process.env.OFFICE_JWT_SECRET_BASE64;
  if (!encoded) throw new OfficeConfigurationError("OFFICE_JWT_SECRET_BASE64 is not configured on the Next.js server.");
  const key = Buffer.from(encoded, "base64");
  if (key.length < 32 || key.toString("base64") !== encoded) {
    throw new OfficeConfigurationError("OFFICE_JWT_SECRET_BASE64 must be standard Base64 encoding of at least 32 random bytes.");
  }
  const issuer = process.env.OFFICE_JWT_ISSUER ?? "binhlaig-office";
  const audience = process.env.OFFICE_JWT_AUDIENCE ?? "binhlaig-sheet-api";
  if (!issuer.trim() || !audience.trim()) throw new OfficeConfigurationError("Office JWT issuer and audience must not be blank.");
  const subject = session.user.id;
  if (!subject?.trim() || subject.length > 255) throw new OfficeConfigurationError("The verified Office account ID is invalid.");
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub: subject, iss: issuer, aud: audience, type: "OFFICE", iat: now, exp: now + 120 })).toString("base64url");
  const input = `${header}.${payload}`;
  return `${input}.${createHmac("sha256", key).update(input).digest("base64url")}`;
}
