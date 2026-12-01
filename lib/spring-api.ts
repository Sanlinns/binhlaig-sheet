import "server-only";
import { randomUUID } from "node:crypto";
import { verifyOfficeSession } from "@/lib/session";
import { issueSheetToken, OfficeConfigurationError } from "@/lib/sheet-token";

export class SpringApiError extends Error {
  constructor(public status: number, public code: string, message: string, public requestId?: string) { super(message); }
}

export function springApiBase() {
  const value = process.env.SPRING_API_URL;
  if (!value) throw new OfficeConfigurationError("SPRING_API_URL is not configured on the Next.js server.");
  let url: URL;
  try { url = new URL(value); } catch { throw new OfficeConfigurationError("SPRING_API_URL must be an absolute HTTP or HTTPS origin."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new OfficeConfigurationError("SPRING_API_URL must contain only the backend HTTP or HTTPS origin.");
  }
  return url.origin;
}

export async function springWorkbookRequest(path = "", query = "", init: { method?: string; body?: string } = {}) {
  const session = await verifyOfficeSession();
  const base = springApiBase();
  const requestId = randomUUID();
  let token: string;
  try { token = issueSheetToken(session); }
  catch (error) {
    if (process.env.NODE_ENV === "development") console.info("office_api", { requestId, configuration: "INVALID" });
    throw error;
  }
  let response: Response;
  try {
    response = await fetch(`${base}/api/sheet/workbooks${path}${query}`, {
      method: init.method ?? "GET", body: init.body,
      headers: { "X-Request-ID": requestId, Authorization: `Bearer ${token}`, Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}) },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
    });
  } catch {
    if (process.env.NODE_ENV === "development") console.info("office_api", { requestId, result: "BACKEND_UNREACHABLE" });
    throw new SpringApiError(503, "BACKEND_UNREACHABLE", "Cannot reach the spreadsheet backend. Check SPRING_API_URL and whether Spring Boot is running.", requestId);
  }
  const failures = new Set(["CONFIGURATION_UNAVAILABLE", "MISSING_BEARER", "EXPIRED", "INVALID_SIGNATURE", "INVALID_CLAIM_ISS", "INVALID_CLAIM_AUD", "INVALID_CLAIM_TYPE", "MISSING_CLAIM_ISS", "MISSING_CLAIM_AUD", "MISSING_CLAIM_TYPE", "INVALID_ALGORITHM", "INVALID_SUBJECT", "MISSING_ISSUED_AT", "MISSING_EXPIRATION", "FUTURE_ISSUED_AT", "INVALID_LIFETIME", "UNSUPPORTED_JWT", "NOT_YET_VALID", "MALFORMED_JWT"]);
  const category = response.headers.get("X-Office-JWT-Failure");
  const safeCategory = category && failures.has(category) ? category : undefined;
  if (process.env.NODE_ENV === "development") console.info("office_api", {
    requestId, configuration: "AVAILABLE", status: response.status,
    chain: response.headers.get("X-Office-Security-Chain") === "sheet" ? "sheet" : "unreported",
    validation: safeCategory ?? (response.ok ? "ACCEPTED" : "UNREPORTED"),
  });
  if (!response.ok) {
    const messages: Record<number, string> = {
      400: "The backend rejected the workbook request. Check its parameters and workbook format.",
      401: "Spring Boot rejected the Office JWT. Check that both servers use the same decoded Office secret, issuer and audience, synchronized clocks, and the current Sheet security chain.",
      403: "Spring Boot denied Office access. Check the Sheet security and origin configuration.",
      404: "The workbook or Sheet endpoint was not found. Check the workbook ID and deployed WorkbookController.",
      409: "This workbook changed on another device. Preserve your edits and reopen before saving.",
      413: "The workbook exceeds the backend payload limit.",
    };
    // Do not pass through arbitrary backend bodies, exception traces or credentials.
    const message = process.env.NODE_ENV === "production" && [401, 403].includes(response.status)
      ? "The spreadsheet service could not authorize this request. Contact the Office administrator."
      : (messages[response.status] ?? "The spreadsheet backend could not complete the request.") + (safeCategory ? ` Validation: ${safeCategory}.` : "");
    throw new SpringApiError(response.status, `SPRING_${response.status}`, message, requestId);
  }
  return response;
}

export type WorkbookSummary = { id: string; name: string; starred: boolean; revision: number; updatedAt: string; createdAt: string; lastOpenedAt: string | null; deletedAt: string | null };
export type WorkbookPage = { content: WorkbookSummary[]; totalElements: number; totalPages: number; number: number; size: number; first: boolean; last: boolean };
export async function listWorkbooks(query = "") : Promise<WorkbookPage> {
  const response = await springWorkbookRequest("", query);
  const data: unknown = await response.json().catch(() => null);
  if (!data || typeof data !== "object" || !("content" in data) || !Array.isArray(data.content) ||
      !("totalElements" in data) || typeof data.totalElements !== "number" || !("number" in data) || typeof data.number !== "number" ||
      !("totalPages" in data) || typeof data.totalPages !== "number" || !("size" in data) || typeof data.size !== "number" ||
      !("first" in data) || typeof data.first !== "boolean" || !("last" in data) || typeof data.last !== "boolean" ||
      data.content.some(item => !item || typeof item.id !== "string" || !/^[0-9a-f-]{36}$/i.test(item.id) || typeof item.name !== "string" || typeof item.updatedAt !== "string" || !Number.isFinite(Date.parse(item.updatedAt)) || typeof item.revision !== "number")) {
    throw new SpringApiError(502, "INVALID_BACKEND_RESPONSE", "Spring Boot returned an unexpected workbook list format.");
  }
  return data as WorkbookPage;
}

export const sheetIntegrationBlocker = "Cloud editing is not enabled yet. The Office dashboard verifies backend authentication when loading actual workbook records.";
