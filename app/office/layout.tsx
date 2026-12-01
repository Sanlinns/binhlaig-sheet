import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, isOfficeAdmin } from "@/lib/auth";

export default async function OfficeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/sign-in");
  }

  if (!isOfficeAdmin(session.user.email)) {
    redirect("/sign-in?error=unauthorized");
  }

  return <>{children}</>;
}