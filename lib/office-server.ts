import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, isOfficeAdmin } from "@/lib/auth";

export async function requireOfficeSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  });
  if (!session?.user?.id) redirect("/sign-in");
  if (!isOfficeAdmin(session.user.email)) {
    redirect("/sign-in?error=unauthorized");
  }
  return session;
}

export function isWorkbookId(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function createOfficeToken(userId: string) {
  const secret = process.env.OFFICE_JWT_SECRET_BASE64?.trim();
  const issuer = process.env.OFFICE_JWT_ISSUER?.trim();
  const audience = process.env.OFFICE_JWT_AUDIENCE?.trim();
  if (!secret || !issuer || !audience) throw new Error("Office JWT configuration is missing.");
  const key = Buffer.from(secret, "base64");
  if (key.length < 32) throw new Error("Invalid Office JWT secret.");
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
    sub: userId, iss: issuer, aud: audience, iat: now, exp: now + 300, type: "OFFICE",
  })}`;
  return `${unsigned}.${createHmac("sha256", key).update(unsigned).digest("base64url")}`;
}

class OfficeReadError extends Error {
  constructor(public readonly status: number) {
    super(`Office read failed: HTTP ${status}`);
  }
}

export function officeReadMessage(error: unknown) {
  if (error instanceof OfficeReadError) {
    switch (error.status) {
      case 401: return "Spring Boot rejected the Office JWT. Check server configuration.";
      case 403: return "Office file access denied.";
      case 404: return "File or workbook API endpoint was not found.";
      default: return `Unable to load Office files (HTTP ${error.status}).`;
    }
  }
  return "Office files could not be loaded. Check the Spring Boot server and API response.";
}

async function readSpring(userId: string, path: string): Promise<unknown> {
  const apiUrl = process.env.SPRING_API_URL?.trim();
  if (!apiUrl) throw new Error("SPRING_API_URL is missing.");
  const response = await fetch(`${apiUrl.replace(/\/+$/, "")}/api/sheet/workbooks${path}`, {
    headers: { Authorization: `Bearer ${createOfficeToken(userId)}`, Accept: "application/json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new OfficeReadError(response.status);
  return response.json();
}

export interface OfficeFileSummary {
  id: string;
  name: string;
  updatedAt: string | null;
}

export interface OfficeWorkbook {
  id: string;
  name: string;
  revision: number;
  data: unknown;
}

function readSummary(value: unknown): OfficeFileSummary {
  if (!isRecord(value) || !isWorkbookId(value.id) ||
      typeof value.name !== "string" || !value.name.trim()) {
    throw new Error("Invalid workbook summary.");
  }
  return { id: value.id, name: value.name, updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : null };
}

export async function listOfficeFiles(userId: string, page: number) {
  const raw = await readSpring(userId, `?page=${page}&size=20`);
  const items = Array.isArray(raw) ? raw : isRecord(raw) ? raw.content : null;
  if (!Array.isArray(items)) throw new Error("Invalid workbook list response.");
  const files = items.map(readSummary);
  const count = isRecord(raw) && typeof raw.totalElements === "number" && Number.isSafeInteger(raw.totalElements) && raw.totalElements >= 0
    ? raw.totalElements : Array.isArray(raw) ? files.length : null;
  const totalPages = isRecord(raw) && typeof raw.totalPages === "number" && Number.isSafeInteger(raw.totalPages) && raw.totalPages >= 0
    ? raw.totalPages : null;
  return { files, count, totalPages };
}

export async function getOfficeFile(userId: string, id: string): Promise<OfficeWorkbook> {
  if (!isWorkbookId(id)) throw new Error("Invalid workbook ID.");
  const raw = await readSpring(userId, `/${encodeURIComponent(id)}`);
  const summary = readSummary(raw);
  if (!isRecord(raw) || summary.id.toLowerCase() !== id.toLowerCase() ||
      typeof raw.revision !== "number" || !Number.isSafeInteger(raw.revision) || raw.revision < 0 ||
      !isRecord(raw.data)) throw new Error("Invalid workbook detail response.");
  return { id: summary.id, name: summary.name, revision: raw.revision, data: raw.data };
}
