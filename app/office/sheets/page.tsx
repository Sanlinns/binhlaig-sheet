import { Suspense } from "react";
import Link from "next/link";

import {
  ArrowLeft,
  BriefcaseBusiness,
  Loader2,
} from "lucide-react";

import SheetEditor from "@/components/sheet/SheetEditor";

import {
  getOfficeFile,
  isWorkbookId,
  officeReadMessage,
  requireOfficeSession,
} from "@/lib/office-server";

type Props = {
  searchParams: Promise<{
    mode?: string | string[];
    id?: string | string[];
  }>;
};

// ==========================================
// Office Sheets Page
// ==========================================

export default function OfficeSheetsPage({
  searchParams,
}: Props) {
  return (
    <Suspense fallback={<LoadingSheet />}>
      <OfficeContent searchParams={searchParams} />
    </Suspense>
  );
}

// ==========================================
// Office Sheet Content
// ==========================================

async function OfficeContent({
  searchParams,
}: Props) {

  const session = await requireOfficeSession();

  const params = await searchParams;

  // ========================================
  // Open Saved Database File
  // ========================================

  if (params.mode === "open") {

    if (!isWorkbookId(params.id)) {
      return (
        <OpenError message="Select a saved file from Office Files." />
      );
    }

    let workbook;

    try {

      workbook = await getOfficeFile(
        session.user.id,
        params.id
      );

    } catch (error) {

      return (
        <OpenError
          message={officeReadMessage(error)}
        />
      );

    }

    return (
      <OfficeEditorLayout>

        <SheetEditor
          key={`${session.user.id}-${workbook.id}`}
          mode="cloud"
          userId={session.user.id}
          initialWorkbook={workbook}
        />

      </OfficeEditorLayout>
    );
  }

  // ========================================
  // New File / Import File
  // ========================================

  return (
    <OfficeEditorLayout>

      <SheetEditor
        key={`${session.user.id}-${
          params.mode === "import"
            ? "import"
            : "new"
        }`}
        mode="cloud"
        userId={session.user.id}
        importMode={params.mode === "import"}
      />

    </OfficeEditorLayout>
  );
}

// ==========================================
// Office Editor Layout
// ==========================================

function OfficeEditorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">

      {/* Office Navigation Header */}

      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-950 sm:px-4">

        {/* Back to Office */}

        <div className="flex min-w-0 items-center gap-3">

          <Link
            href="/office"
            aria-label="Back to Office"
            title="Back to Office"
            className="inline-flex h-8 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 transition-colors hover:border-blue-500/30 hover:bg-blue-500/10 hover:text-blue-600 dark:border-slate-800 dark:text-slate-300 dark:hover:text-blue-400"
          >

            <ArrowLeft className="size-4" />

            <span>Office</span>

          </Link>

          <div className="h-5 w-px shrink-0 bg-slate-200 dark:bg-slate-800" />

          <span className="size-2 shrink-0 rounded-full bg-blue-500" />

          <span className="truncate text-xs font-medium text-slate-600 dark:text-slate-300">

            Binhlaig Office

          </span>

        </div>

        {/* Business Edition */}

        <div className="flex shrink-0 items-center gap-1.5 rounded-md bg-blue-500/10 px-2.5 py-1.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400 sm:text-xs">

          <BriefcaseBusiness className="size-3.5" />

          <span className="hidden sm:inline">
            Business Edition
          </span>

          <span className="sm:hidden">
            Business
          </span>

        </div>

      </header>

      {/* Sheet Editor */}

      <div className="relative min-h-0 flex-1 overflow-auto">

        {children}

      </div>

    </div>
  );
}

// ==========================================
// Open File Error
// ==========================================

function OpenError({
  message,
}: {
  message: string;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-5 dark:bg-slate-950">

      <div
        role="alert"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900"
      >

        <h1 className="font-semibold">
          Could not open file
        </h1>

        <p className="mt-2 text-sm text-slate-500">
          {message}
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">

          <Link
            href="/office"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium dark:border-slate-700"
          >

            <ArrowLeft className="size-4" />

            Office

          </Link>

          <Link
            href="/office/files"
            className="inline-flex items-center rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >

            Office Files

          </Link>

        </div>

      </div>

    </main>
  );
}

// ==========================================
// Loading Spreadsheet
// ==========================================

function LoadingSheet() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-slate-950">

      <div
        role="status"
        className="flex flex-col items-center gap-4"
      >

        <Loader2 className="size-10 animate-spin text-blue-600" />

        <p className="text-sm text-slate-500">
          Loading spreadsheet...
        </p>

      </div>

    </main>
  );
}