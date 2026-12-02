import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth, isOfficeAdmin } from "@/lib/auth";

// =====================================
// Get Current Session
// =====================================

export async function getEditionSession() {
  return auth.api.getSession({
    headers: await headers(),

    query: {
      disableCookieCache: true,
    },
  });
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