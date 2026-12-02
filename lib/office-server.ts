import "server-only";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { getAuth, isOfficeAdmin } from "@/lib/auth";

// ==========================================
// Office Session
// ==========================================

export async function requireOfficeSession() {
  const session = await (await getAuth()).api.getSession({
    headers: await headers(),
    query: {
      disableCookieCache: true,
    },
  });

  if (!session?.user?.id) {
    redirect("/sign-in");
  }

  if (!isOfficeAdmin(session.user.email)) {
    redirect("/sign-in?error=unauthorized");
  }

  return session;
}

// ==========================================
// Workbook ID Validation
// ==========================================

export function isWorkbookId(
  value: unknown
): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value
    )
  );
}

// ==========================================
// Object Validation
// ==========================================

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

// ==========================================
// Create Office JWT
// ==========================================

function createOfficeToken(userId: string) {
  const secret =
    process.env.OFFICE_JWT_SECRET_BASE64?.trim();

  const issuer =
    process.env.OFFICE_JWT_ISSUER?.trim();

  const audience =
    process.env.OFFICE_JWT_AUDIENCE?.trim();

  if (!secret || !issuer || !audience) {
    throw new Error(
      "Office JWT configuration is missing."
    );
  }

  if (!userId.trim()) {
    throw new Error("Invalid Office user ID.");
  }

  const key = Buffer.from(secret, "base64");

  if (key.length < 32) {
    throw new Error(
      "Invalid Office JWT secret."
    );
  }

  const now = Math.floor(Date.now() / 1000);

  const encode = (value: object) =>
    Buffer.from(
      JSON.stringify(value)
    ).toString("base64url");

  const unsigned = `${encode({
    alg: "HS256",
    typ: "JWT",
  })}.${encode({
    sub: userId,
    iss: issuer,
    aud: audience,
    iat: now,
    exp: now + 300,
    type: "OFFICE",
  })}`;

  const signature = createHmac(
    "sha256",
    key
  )
    .update(unsigned)
    .digest("base64url");

  return `${unsigned}.${signature}`;
}

// ==========================================
// Office API Error
// ==========================================

export class OfficeApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly method: string = "GET"
  ) {
    super(
      `Office ${method} failed: HTTP ${status}`
    );

    this.name = "OfficeApiError";
  }
}

// ==========================================
// Read Error Message
// ==========================================

export function officeReadMessage(
  error: unknown
) {
  if (error instanceof OfficeApiError) {
    switch (error.status) {
      case 401:
        return "Spring Boot rejected the Office JWT. Check server configuration.";

      case 403:
        return "Office file access denied.";

      case 404:
        return "File or workbook API endpoint was not found.";

      case 429:
        return "Too many requests. Please try again later.";

      default:
        return `Unable to load Office files (HTTP ${error.status}).`;
    }
  }

  return "Office files could not be loaded. Check the Spring Boot server and API response.";
}

// ==========================================
// Delete Error Message
// ==========================================

export function officeDeleteMessage(
  error: unknown
) {
  if (error instanceof OfficeApiError) {
    switch (error.status) {
      case 400:
        return "စာရင်းဖိုင် ID မမှန်ကန်ပါ။";

      case 401:
        return "Office Authentication မအောင်မြင်ပါ။";

      case 403:
        return "ဤစာရင်းဖိုင်ကို ဖျက်ပိုင်ခွင့်မရှိပါ။";

      case 404:
        return "ဖျက်လိုသော စာရင်းဖိုင် သို့မဟုတ် Delete API မတွေ့ပါ။";

      case 405:
        return "Spring Boot တွင် DELETE Method အသုံးပြု၍မရပါ။";

      case 409:
        return "စာရင်းဖိုင်ကို လက်ရှိအခြေအနေတွင် ဖျက်၍မရပါ။";

      case 429:
        return "Request များလွန်းနေပါသည်။ ထပ်မံကြိုးစားပါ။";

      default:
        return `စာရင်းဖိုင်ကို ဖျက်၍မရပါ။ HTTP ${error.status}`;
    }
  }

  return "စာရင်းဖိုင် ဖျက်ခြင်း မအောင်မြင်ပါ။ Backend Server ကို စစ်ဆေးပါ။";
}

// ==========================================
// Spring Boot Request Helper
// ==========================================

async function requestSpring(
  userId: string,
  path: string,
  method: "GET" | "DELETE" = "GET"
): Promise<Response> {

  const apiUrl =
    process.env.SPRING_API_URL?.trim();

  if (!apiUrl) {
    throw new Error(
      "SPRING_API_URL is missing."
    );
  }

  const endpoint =
    `${apiUrl.replace(/\/+$/, "")}` +
    `/api/sheet/workbooks${path}`;

  const response = await fetch(endpoint, {
    method,

    headers: {
      Authorization:
        `Bearer ${createOfficeToken(userId)}`,

      Accept: "application/json",
    },

    cache: "no-store",

    redirect: "error",

    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new OfficeApiError(
      response.status,
      method
    );
  }

  return response;
}

// ==========================================
// Read Spring Boot JSON
// ==========================================

async function readSpring(
  userId: string,
  path: string
): Promise<unknown> {

  const response = await requestSpring(
    userId,
    path,
    "GET"
  );

  return response.json();
}

// ==========================================
// Office File Types
// ==========================================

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

// ==========================================
// Validate File Summary
// ==========================================

function readSummary(
  value: unknown
): OfficeFileSummary {

  if (
    !isRecord(value) ||
    !isWorkbookId(value.id) ||
    typeof value.name !== "string" ||
    !value.name.trim()
  ) {
    throw new Error(
      "Invalid workbook summary."
    );
  }

  return {
    id: value.id,

    name: value.name,

    updatedAt:
      typeof value.updatedAt === "string"
        ? value.updatedAt
        : null,
  };
}

// ==========================================
// GET — Office Files
// ==========================================

export async function listOfficeFiles(
  userId: string,
  page: number
) {

  const safePage =
    Number.isSafeInteger(page) &&
    page >= 0 &&
    page <= 100000
      ? page
      : 0;

  const raw = await readSpring(
    userId,
    `?page=${safePage}&size=20`
  );

  const items = Array.isArray(raw)
    ? raw
    : isRecord(raw)
      ? raw.content
      : null;

  if (!Array.isArray(items)) {
    throw new Error(
      "Invalid workbook list response."
    );
  }

  const files = items.map(readSummary);

  const count =
    isRecord(raw) &&
    typeof raw.totalElements === "number" &&
    Number.isSafeInteger(raw.totalElements) &&
    raw.totalElements >= 0
      ? raw.totalElements
      : Array.isArray(raw)
        ? files.length
        : null;

  const totalPages =
    isRecord(raw) &&
    typeof raw.totalPages === "number" &&
    Number.isSafeInteger(raw.totalPages) &&
    raw.totalPages >= 0
      ? raw.totalPages
      : null;

  return {
    files,
    count,
    totalPages,
  };
}

// ==========================================
// GET — Open Office Workbook
// ==========================================

export async function getOfficeFile(
  userId: string,
  id: string
): Promise<OfficeWorkbook> {

  if (!isWorkbookId(id)) {
    throw new Error(
      "Invalid workbook ID."
    );
  }

  const raw = await readSpring(
    userId,
    `/${encodeURIComponent(id)}`
  );

  const summary = readSummary(raw);

  if (
    !isRecord(raw) ||
    summary.id.toLowerCase() !==
      id.toLowerCase() ||
    typeof raw.revision !== "number" ||
    !Number.isSafeInteger(raw.revision) ||
    raw.revision < 0 ||
    !isRecord(raw.data)
  ) {
    throw new Error(
      "Invalid workbook detail response."
    );
  }

  return {
    id: summary.id,

    name: summary.name,

    revision: raw.revision,

    data: raw.data,
  };
}

// ==========================================
// DELETE — Office Workbook
// ==========================================

export async function deleteOfficeFile(
  userId: string,
  id: string
): Promise<void> {

  // Validate Workbook ID

  if (!isWorkbookId(id)) {
    throw new Error(
      "Invalid workbook ID."
    );
  }

  // Delete workbook from Spring Boot

  const response = await requestSpring(
    userId,

    `/${encodeURIComponent(id)}`,

    "DELETE"
  );

  // Successful deletion may return HTTP 204.
  // Do not attempt to parse an empty JSON body.

  if (
    response.status !== 200 &&
    response.status !== 204
  ) {
    throw new OfficeApiError(
      response.status,
      "DELETE"
    );
  }
}