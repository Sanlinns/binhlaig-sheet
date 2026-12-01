import "server-only";
import { OfficeSessionError, verifyOfficeSession } from "@/lib/session";
import { OfficeConfigurationError } from "@/lib/sheet-token";
import { SpringApiError, springWorkbookRequest } from "@/lib/spring-api";

const uuid = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
const headers = { "Cache-Control": "private, no-store" };
export async function handleWorkbookRequest(request: Request, path = "") {
  const method = request.method;
  const allowed = method === "GET" ? new RegExp(`^(/trash|/${uuid})?$`) :
    method === "POST" ? new RegExp(`^(/${uuid}/(duplicate|restore))?$`) :
    method === "PATCH" ? new RegExp(`^/${uuid}/(name|star)$`) :
    method === "PUT" ? new RegExp(`^/${uuid}$`) : new RegExp(`^/${uuid}(/permanent)?$`);
  if (!allowed.test(path)) return Response.json({ error: "Invalid workbook endpoint" }, { status: 404, headers });
  if (method !== "GET") {
    const expected = new URL(process.env.OFFICE_FRONTEND_ORIGIN || process.env.BETTER_AUTH_URL || request.url).origin;
    if (request.headers.get("origin") !== expected || request.headers.get("sec-fetch-site") === "cross-site") {
      return Response.json({ error: "Invalid request origin" }, { status: 403, headers });
    }
  }
  try {
    await verifyOfficeSession();
    const incoming = new URL(request.url).searchParams;
    const query = new URLSearchParams();
    for (const key of ["page", "size", "search", "sort", "direction", "starred", "recent"]) {
      if (incoming.has(key)) query.set(key, incoming.get(key)!);
    }
    let body: string | undefined;
    if (["POST", "PUT", "PATCH"].includes(method)) {
      // Bound actual streamed bytes before buffering or forwarding mutations.
      const reader = request.body?.getReader();
      if (reader) {
        const chunks: Uint8Array[] = []; let size = 0;
        while (true) {
          const result = await reader.read(); if (result.done) break;
          size += result.value.byteLength;
          if (size > 10485760) { await reader.cancel(); return Response.json({ error: "Workbook payload too large" }, { status: 413, headers }); }
          chunks.push(result.value);
        }
        if (size) body = Buffer.concat(chunks).toString("utf8");
      }
    }
    const response = await springWorkbookRequest(path, query.size ? `?${query}` : "", { method, body });
    if (response.status === 204) return new Response(null, { status: 204, headers });
    return new Response(await response.text(), { status: response.status, headers: { ...headers, "Content-Type": "application/json", ...(response.headers.get("X-Request-ID") ? { "X-Request-ID": response.headers.get("X-Request-ID")! } : {}) } });
  } catch (error) {
    const status = error instanceof OfficeSessionError ? error.status : error instanceof SpringApiError ? error.status : 503;
    const message = error instanceof OfficeSessionError || error instanceof SpringApiError || error instanceof OfficeConfigurationError ? error.message : "The Office authentication service is unavailable. Please try again.";
    return Response.json({ error: error instanceof SpringApiError ? error.code : "OFFICE_REQUEST_FAILED", message, ...(error instanceof SpringApiError && error.requestId ? { requestId: error.requestId } : {}) }, { status, headers: { ...headers, ...(error instanceof SpringApiError && error.requestId ? { "X-Request-ID": error.requestId } : {}) } });
  }
}
