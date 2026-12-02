import { Suspense } from "react";
import Link from "next/link";

import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  FileSpreadsheet,
  FolderOpen,
  Search,
  Loader2,
} from "lucide-react";

import {
  listOfficeFiles,
  officeReadMessage,
  requireOfficeSession,
} from "@/lib/office-server";

import ShareWorkbookDialog from "@/components/office/ShareWorkbookDialog";
import DeleteWorkbookDialog from "@/components/office/DeleteWorkbookDialog";

type Props = {
  searchParams: Promise<{
    page?: string | string[];
    q?: string | string[];
  }>;
};

// ==========================================
// Office Files Page
// ==========================================

export default function OfficeFilesPage({
  searchParams,
}: Props) {
  return (
    <main className="min-h-dvh bg-slate-50 px-4 py-6 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-8">

      <div className="mx-auto max-w-6xl">

        {/* Page Header */}

        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">

          <div className="flex items-center gap-3">

            <Link
              href="/office"
              aria-label="Back to Office"
              className="rounded-lg border p-2 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="size-5" />
            </Link>

            <div className="rounded-xl bg-blue-600 p-3 text-white">
              <FolderOpen className="size-6" />
            </div>

            <div>

              <h1 className="text-xl font-semibold">
                Office Files
              </h1>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Binhlaig Business Edition
              </p>

            </div>

          </div>

          <Link
            href="/office/sheets?mode=new"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700"
          >
            <FilePlus2 className="size-4" />
            New File
          </Link>

        </header>

        <Suspense fallback={<LoadingFiles />}>

          <FileList searchParams={searchParams} />

        </Suspense>

      </div>

    </main>
  );
}

// ==========================================
// File List
// ==========================================

async function FileList({
  searchParams,
}: Props) {

  const session = await requireOfficeSession();

  const params = await searchParams;

  const input =
    typeof params.page === "string"
      ? Number(params.page)
      : 0;

  const page =
    Number.isSafeInteger(input) &&
      input >= 0 &&
      input <= 100000
      ? input
      : 0;

  const q =
    typeof params.q === "string"
      ? params.q.trim().slice(0, 255)
      : "";

  let result;

  try {
    result = await listOfficeFiles(
      session.user.id,
      page
    );
  } catch (error) {
    return (
      <section
        role="alert"
        className="rounded-xl border border-red-200 bg-white p-6 dark:border-red-900 dark:bg-slate-900"
      >

        <h2 className="font-semibold">
          Could not load saved files
        </h2>

        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          {officeReadMessage(error)}
        </p>

        <Link
          href="/office/files"
          className="mt-4 inline-block text-sm font-medium text-blue-600 dark:text-blue-400"
        >
          Retry
        </Link>

      </section>
    );
  }

  const {
    files,
    count,
    totalPages,
  } = result;

  const visible = files.filter((file) =>
    file.name
      .toLocaleLowerCase()
      .includes(q.toLocaleLowerCase())
  );

  const pageUrl = (p: number) =>
    `/office/files?${new URLSearchParams({
      page: String(p),
      ...(q ? { q } : {}),
    })}`;

  const dateFormatter = new Intl.DateTimeFormat(
    "en-GB",
    {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Tokyo",
    }
  );

  return (
    <section className="space-y-4">

      {/* Saved Files Header */}

      <div className="flex flex-wrap items-center justify-between gap-3">

        <div>

          <h2 className="text-lg font-semibold">

            Saved Files
            {count !== null ? ` (${count})` : ""}

          </h2>

          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            သင့် Account ဖြင့် သိမ်းထားသော စာရင်းများ
          </p>

        </div>

        {/* Search */}

        <form
          action="/office/files"
          method="get"
          className="flex w-full items-center gap-2 rounded-lg border bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900 sm:w-auto"
        >

          <Search className="size-4 shrink-0 text-slate-500" />

          <input
            type="hidden"
            name="page"
            value={page}
          />

          <input
            name="q"
            defaultValue={q}
            maxLength={255}
            aria-label="Search files on this page"
            placeholder="Search this page..."
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />

          <button
            type="submit"
            className="text-sm font-medium text-blue-600 dark:text-blue-400"
          >
            Search
          </button>

        </form>

      </div>

      {/* Saved File List */}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">

        {visible.length === 0 ? (

          <div className="p-10 text-center">

            <FolderOpen className="mx-auto mb-3 size-10 text-slate-400" />

            <p className="font-medium">
              {q
                ? "No matching files on this page"
                : "No saved files on this page"}
            </p>

            <p className="mt-2 text-sm text-slate-500">

              {q
                ? "Clear the search or try another page."
                : "New File ကိုဖွင့်ပြီး Save လုပ်နိုင်ပါသည်။"}

            </p>

            {q && (

              <Link
                href={`/office/files?page=${page}`}
                className="mt-4 inline-block text-sm text-blue-600"
              >
                Clear search
              </Link>

            )}

          </div>

        ) : (

          visible.map((file) => {

            const fileName = file.name.replace(
              /\.binhlaigsheet$/i,
              ""
            );

            const openUrl =
              `/office/sheets?mode=open&id=${encodeURIComponent(file.id)}`;

            const updatedAt =
              file.updatedAt &&
                !Number.isNaN(Date.parse(file.updatedAt))
                ? dateFormatter.format(
                  new Date(file.updatedAt)
                ) + " JST"
                : "Saved workbook";

            return (

              <div
                key={file.id}
                className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4 transition-colors last:border-b-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
              >

                {/* File Information */}

                <Link
                  href={openUrl}
                  className="group flex min-w-0 flex-1 items-center gap-3"
                >

                  <div className="shrink-0 rounded-xl bg-emerald-500/10 p-3 text-emerald-600 dark:text-emerald-400">

                    <FileSpreadsheet className="size-6" />

                  </div>

                  <div className="min-w-0 flex-1">

                    <p className="break-words text-sm font-medium group-hover:text-blue-600 dark:group-hover:text-blue-400 sm:text-base">

                      {fileName}.binhlaigsheet

                    </p>

                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">

                      {updatedAt}

                    </p>

                  </div>

                </Link>

                {/* File Actions */}

                <div className="flex shrink-0 items-center gap-2">

                  {/* Share Button */}

                  <ShareWorkbookDialog
                    workbookId={file.id}
                    workbookName={fileName}
                  />

                  {/* Open Button */}

                  <Link
                    href={openUrl}
                    className="inline-flex h-9 items-center gap-1 rounded-lg bg-blue-500/10 px-3 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-500/20 dark:text-blue-400 sm:text-sm"
                  >
                    Open

                    <ChevronRight className="size-4" />
                  </Link>

                  {/* Delete Button */}

                  <DeleteWorkbookDialog
                    workbookId={file.id}
                    workbookName={fileName}
                  />


                </div>

              </div>

            );
          })

        )}

      </div>

      {/* Pagination */}

      {totalPages !== null && totalPages > 1 && (

        <nav
          aria-label="File pages"
          className="flex items-center justify-between gap-3 text-sm"
        >

          {page > 0 ? (

            <Link
              className="flex items-center gap-1 text-blue-600 dark:text-blue-400"
              href={pageUrl(page - 1)}
            >

              <ChevronLeft className="size-4" />
              Previous

            </Link>

          ) : <span />}

          <span>
            Page {page + 1} / {totalPages}
          </span>

          {page + 1 < totalPages ? (

            <Link
              className="flex items-center gap-1 text-blue-600 dark:text-blue-400"
              href={pageUrl(page + 1)}
            >

              Next
              <ChevronRight className="size-4" />

            </Link>

          ) : <span />}

        </nav>

      )}

    </section>
  );
}

// ==========================================
// Loading
// ==========================================

function LoadingFiles() {
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900"
    >

      <Loader2 className="size-5 animate-spin text-blue-600" />

      Loading saved files...

    </div>
  );
}