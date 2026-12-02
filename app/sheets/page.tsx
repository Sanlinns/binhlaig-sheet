import Link from "next/link";
import { Suspense } from "react";

import {
  BriefcaseBusiness,
  ArrowUpRight,
  ArrowLeft,
} from "lucide-react";

import SheetEditor from "@/components/sheet/SheetEditor";

import { requireFreeEdition } from "@/lib/edition-access";

interface PageProps {
  searchParams: Promise<{
    mode?: string;
  }>;
}

export default function Page({
  searchParams,
}: PageProps) {
  return (
    <Suspense fallback={<LoadingSheet />}>
      <SheetContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SheetContent({
  searchParams,
}: PageProps) {

  // Session ရှိပါက Free Edition အသုံးပြုခွင့်မပြုရန်
  await requireFreeEdition();

  const params = await searchParams;

  return (
    <main className="flex h-dvh w-full flex-col overflow-hidden bg-white dark:bg-slate-950">

      {/* Free Edition Header */}

      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-950 sm:px-4">

        <div className="flex min-w-0 items-center gap-2">

          <Link
            href="/"
            aria-label="Back to Home"
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="size-4" />
          </Link>

          <span className="size-2 shrink-0 rounded-full bg-emerald-500" />

          <span className="truncate text-xs font-medium text-slate-600 dark:text-slate-300">
            Binhlaig Sheet
          </span>

          <span className="shrink-0 rounded-md bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
            Free Edition
          </span>

        </div>

        {/* Office Sign In */}

        <Link
          href="/sign-in"
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700"
        >
          <BriefcaseBusiness className="size-4" />

          <span className="hidden sm:inline">
            Office Sign In
          </span>

          <span className="sm:hidden">
            Sign In
          </span>

          <ArrowUpRight className="size-3" />
        </Link>

      </div>

      {/* Free Sheet Editor */}

      <div className="relative min-h-0 flex-1 overflow-auto">

        <SheetEditor
          key={params.mode ?? "continue"}
          mode="local"
          importMode={params.mode === "import"}
        />

      </div>

    </main>
  );
}

function LoadingSheet() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-slate-950">

      <div className="flex flex-col items-center gap-3">

        <div className="size-9 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />

        <p className="text-sm text-slate-500">
          Loading spreadsheet...
        </p>

      </div>

    </main>
  );
}