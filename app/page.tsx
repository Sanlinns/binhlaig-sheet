import { Suspense } from "react";

import FreeWorkspace from "@/components/home/FreeWorkspace";

import { requireFreeEdition } from "@/lib/edition-access";

export default function Page() {
  return (
    <Suspense fallback={<LoadingWorkspace />}>
      <FreePageContent />
    </Suspense>
  );
}

async function FreePageContent() {
  await requireFreeEdition();

  return <FreeWorkspace />;
}

function LoadingWorkspace() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-slate-950">
      <div className="flex flex-col items-center gap-3">

        <div className="size-9 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />

        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Loading workspace...
        </p>

      </div>
    </main>
  );
}