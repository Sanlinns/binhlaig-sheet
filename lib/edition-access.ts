import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { getAuth, isOfficeAdmin } from "@/lib/auth";
import { DatabaseUnavailableError, logDatabaseError } from "@/lib/mongo-diagnostics";

// =====================================
// Get Current Session
// =====================================

export async function getEditionSession() {
  const requestHeaders = await headers();
  try {
    return await (await getAuth()).api.getSession({
      headers: requestHeaders,
      query: { disableCookieCache: true },
    });
  } catch (error) {
    logDatabaseError("edition-session", error);
    throw new DatabaseUnavailableError();
  }
}

// =====================================
// Free Edition Access
// =====================================

export async function requireFreeEdition() {
  const session = await getEditionSession();

  if (session?.user?.id) {
    if (isOfficeAdmin(session.user.email)) {
      redirect("/office");
    }

    redirect("/sign-in?error=unauthorized");
  }
}

// =====================================
// Business Edition Access
// =====================================

export async function requireOfficeEdition() {
  const session = await getEditionSession();

  if (!session?.user?.id) {
    redirect("/sign-in");
  }

  if (!isOfficeAdmin(session.user.email)) {
    redirect("/sign-in?error=unauthorized");
  }

  return session;
}
