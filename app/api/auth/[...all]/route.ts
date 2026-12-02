import { getAuth } from "@/lib/auth";
import { logDatabaseError } from "@/lib/mongo-diagnostics";
import { toNextJsHandler } from "better-auth/next-js";

// cacheComponents uses the default Node.js runtime; no runtime segment export.
async function handle(request: Request) {
  try {
    const handlers = toNextJsHandler(await getAuth());
    return await (request.method === "GET" ? handlers.GET(request) : handlers.POST(request));
  } catch (error) {
    logDatabaseError("auth-route", error);
    return Response.json({ code: "DATABASE_UNAVAILABLE", message: "Authentication is temporarily unavailable. Please retry." },
      { status: 503, headers: { "Retry-After": "5", "Cache-Control": "no-store" } });
  }
}

export const GET = handle;
export const POST = handle;
