"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import {
  FileSpreadsheet,
  FilePlus2,
  FolderOpen,
  ArrowUpRight,
  ShieldCheck,
  Upload,
  Database,
  ChevronRight,
  BriefcaseBusiness,
  Loader2,
  Monitor,
} from "lucide-react";

import SignOutButton from "@/components/auth/sign-out-button";

const actionClass =
  "group flex w-full items-center gap-4 px-4 py-5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 sm:px-6";

export default function OfficePage() {
  const router = useRouter();

  const fileInput = useRef<HTMLInputElement>(null);

  const importingRef = useRef(false);

  const [importing, setImporting] = useState(false);

  const [error, setError] = useState("");

  // =====================================
  // Import file from PC / Phone / Tablet
  // =====================================

  async function importFile(file: File) {
    if (importingRef.current) return;

    setError("");

    if (!/\.(binhlaigsheet|xlsx|csv)$/i.test(file.name)) {
      setError(
        "ဖွင့်လိုသော File အမျိုးအစားကို အသုံးပြု၍မရပါ။"
      );

      return;
    }

    importingRef.current = true;

    setImporting(true);

    let db: IDBDatabase | undefined;

    try {
      db = await new Promise<IDBDatabase>(
        (resolve, reject) => {
          const request = indexedDB.open(
            "binhlaig-file-import",
            1
          );

          request.onupgradeneeded = () => {
            if (
              !request.result.objectStoreNames.contains(
                "files"
              )
            ) {
              request.result.createObjectStore("files");
            }
          };

          request.onsuccess = () =>
            resolve(request.result);

          request.onerror = () =>
            reject(request.error);

          request.onblocked = () =>
            reject(
              new Error("File storage is blocked.")
            );
        }
      );

      await new Promise<void>((resolve, reject) => {
        const transaction = db!.transaction(
          "files",
          "readwrite"
        );

        transaction
          .objectStore("files")
          .put(file, "pending");

        transaction.oncomplete = () => resolve();

        transaction.onerror = () =>
          reject(transaction.error);

        transaction.onabort = () =>
          reject(transaction.error);
      });

      router.push("/office/sheets?mode=import");
    } catch {
      setError(
        "File ကို ဖွင့်၍မရပါ။ ထပ်မံကြိုးစားပါ။"
      );
    } finally {
      db?.close();

      importingRef.current = false;

      setImporting(false);
    }
  }

  return (
    <main className="min-h-dvh w-full bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">

      {/* =====================================
          Header
      ===================================== */}

      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/90">

        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">

          <div className="flex min-w-0 items-center gap-3">

            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">

              <FileSpreadsheet className="size-6" />

            </div>

            <div className="min-w-0">

              <h1 className="truncate text-base font-semibold sm:text-lg">
                Binhlaig Office
              </h1>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Business Edition
              </p>

            </div>

          </div>

          <SignOutButton />

        </div>

      </header>

      {/* =====================================
          Main Content
      ===================================== */}

      <section className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">

        {/* Welcome */}

        <div className="mb-7">

          <div className="mb-2 flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-400">

            <BriefcaseBusiness className="size-4" />

            OFFICE WORKSPACE

          </div>

          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Your workspace
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Create, manage and organize your spreadsheets.
          </p>

          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            စာရင်းအသစ်ရေးသားရန်နှင့် သိမ်းထားသော
            စာရင်းများ ပြန်လည်ဖွင့်ရန်။
          </p>

        </div>

        {/* =====================================
            Workspace Information
        ===================================== */}

        <div className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2">

          {/* Workspace Card */}

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">

            <div className="flex items-center justify-between">

              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Workspace
              </p>

              <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" />

            </div>

            <div className="mt-4 flex items-center gap-3">

              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">

                <BriefcaseBusiness className="size-5" />

              </div>

              <div>

                <h3 className="text-base font-semibold">
                  Business Edition
                </h3>

                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Authenticated access
                </p>

              </div>

            </div>

          </div>

          {/* Storage Card */}

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">

            <div className="flex items-center justify-between">

              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                File Storage
              </p>

              <Database className="size-4 text-blue-600 dark:text-blue-400" />

            </div>

            <div className="mt-4 flex items-center gap-3">

              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">

                <Database className="size-5" />

              </div>

              <div>

                <h3 className="text-base font-semibold">
                  PostgreSQL
                </h3>

                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Account-based storage
                </p>

              </div>

            </div>

          </div>

        </div>

        {/* =====================================
            Quick Actions
        ===================================== */}

        <div className="mb-3 flex items-center justify-between">

          <h2 className="text-sm font-semibold">
            Quick Actions
          </h2>

          <span className="text-xs text-slate-400">
            File management
          </span>

        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">

          {/* New File */}

          <Link
            href="/office/sheets?mode=new"
            className={actionClass}
          >

            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">

              <FilePlus2 className="size-6" />

            </div>

            <div className="min-w-0 flex-1">

              <h3 className="text-sm font-semibold">
                New File
              </h3>

              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                စာရင်းအသစ် တည်ဆောက်ရန်
              </p>

            </div>

            <ChevronRight className="size-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />

          </Link>

          <div className="mx-4 border-t border-slate-100 dark:border-slate-800 sm:mx-6" />

          {/* Open Database File */}

          <Link
            href="/office/files"
            className={actionClass}
          >

            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">

              <FolderOpen className="size-6" />

            </div>

            <div className="min-w-0 flex-1">

              <h3 className="text-sm font-semibold">
                Open File
              </h3>

              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Database ထဲ သိမ်းထားသော
                စာရင်းများ ပြန်ဖွင့်ရန်
              </p>

            </div>

            <span className="hidden rounded-md bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400 sm:inline-flex">
              Saved Files
            </span>

            <ChevronRight className="size-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />

          </Link>

          <div className="mx-4 border-t border-slate-100 dark:border-slate-800 sm:mx-6" />

          {/* Hidden File Input */}

          <input
            ref={fileInput}
            type="file"
            accept=".binhlaigsheet,.xlsx,.csv"
            className="hidden"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];

              event.currentTarget.value = "";

              if (file) {
                void importFile(file);
              }
            }}
          />

          {/* Import Local File */}

          <button
            type="button"
            disabled={importing}
            onClick={() => fileInput.current?.click()}
            className={`${actionClass} disabled:cursor-wait disabled:opacity-60`}
          >

            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">

              {importing ? (
                <Loader2 className="size-6 animate-spin" />
              ) : (
                <Upload className="size-6" />
              )}

            </div>

            <div className="min-w-0 flex-1">

              <h3 className="text-sm font-semibold">

                {importing
                  ? "Opening File..."
                  : "Import File"}

              </h3>

              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                PC၊ Tablet သို့မဟုတ် ဖုန်းထဲမှ
                File ဖွင့်ရန်
              </p>

              <p className="mt-1 text-[10px] text-slate-400">
                .binhlaigsheet / .xlsx / .csv
              </p>

            </div>

            <Monitor className="hidden size-4 text-slate-400 sm:block" />

            <ChevronRight className="size-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />

          </button>

        </div>

        {/* Import Error */}

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-600 dark:border-red-900 dark:bg-red-950/30 dark:text-red-400"
          >
            {error}
          </div>
        )}

        {/* =====================================
            Other Workspace
        ===================================== */}

        <div className="mb-3 mt-8">

          <h2 className="text-sm font-semibold">
            Other Workspace
          </h2>

        </div>

        <Link
          href="/sheets"
          className="group flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-5 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800 sm:px-6"
        >

          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">

            <FileSpreadsheet className="size-6" />

          </div>

          <div className="min-w-0 flex-1">

            <div className="flex flex-wrap items-center gap-2">

              <h3 className="text-sm font-semibold">
                Binhlaig Sheet
              </h3>

              <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                Free Edition
              </span>

            </div>

            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Local Spreadsheet Editor
            </p>

          </div>

          <ArrowUpRight className="size-4 shrink-0 text-slate-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />

        </Link>

        {/* =====================================
            Footer
        ===================================== */}

        <footer className="mt-12 flex flex-col items-center justify-center gap-2 pb-6">

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">

            <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" />

            Secure Business Workspace

          </div>

          <p className="text-[10px] text-slate-400">
            Binhlaig Office · Business Edition
          </p>

        </footer>

      </section>

    </main>
  );
}