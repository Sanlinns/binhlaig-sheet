import { Suspense, type ReactNode } from "react";

import { requireOfficeEdition } from "@/lib/edition-access";
import { DatabaseUnavailableError } from "@/lib/mongo-diagnostics";
import OfficeUnavailable from "@/components/office/office-unavailable";

interface LayoutProps {
  children: ReactNode;
}

export default function OfficeLayout({
  children,
}: LayoutProps) {
  return (
    <Suspense fallback={<LoadingOffice />}>
      <ProtectedOffice>
        {children}
      </ProtectedOffice>
    </Suspense>
  );
}

async function ProtectedOffice({
  children,
}: LayoutProps) {

  // Better Auth Session & Office Admin Permission
  try {
    await requireOfficeEdition();
  } catch (error) {
    if (error instanceof DatabaseUnavailableError) return <OfficeUnavailable />;
    throw error; // Preserve authentication redirects and unexpected framework errors.
  }

  return <>{children}</>;
}

function LoadingOffice() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-slate-950">

      <div className="flex flex-col items-center gap-4">

        <div className="size-10 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />

        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Binhlaig Office
        </h2>

        <p className="text-sm text-slate-500">
          Checking session...
        </p>

      </div>

    </main>
  );
}
