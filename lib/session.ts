import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
export class OfficeSessionError extends Error {
  constructor(public status: 401 | 403) { super(status === 401 ? "Session Expired" : "Office access denied"); }
}
export async function verifyOfficeSession() {
  const requestHeaders = await headers();
  const { getAuth, isOfficeAdmin } = await import("@/lib/auth");
  const session = await (await getAuth()).api.getSession({ headers: requestHeaders, query: { disableCookieCache: true } });
  if (!session) throw new OfficeSessionError(401);
  if (!isOfficeAdmin(session.user.email)) throw new OfficeSessionError(403);
  return session;
}
export async function requireOfficeSession() {
  try { return await verifyOfficeSession(); }
  catch (error) {
    if (error instanceof OfficeSessionError) redirect(error.status === 401 ? "/sign-in" : "/sign-in?error=unauthorized");
    throw error;
  }
}
