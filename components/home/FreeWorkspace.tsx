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
    HardDrive,
    ChevronRight,
    BriefcaseBusiness,
    Loader2,
    History,
} from "lucide-react";
import SheetPreview from "@/components/sheet/SheetPreview";

const actionClass =
    "group flex w-full items-center gap-4 px-4 py-5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 sm:px-6";

export default function FreeWorkspace() {
    const router = useRouter();

    const fileInput = useRef<HTMLInputElement>(null);

    const importingRef = useRef(false);

    const [importing, setImporting] = useState(false);

    const [error, setError] = useState("");

    // =====================================
    // Create New File
    // =====================================

    function createNewFile() {
        const confirmed = window.confirm(
            "စာရင်းအသစ် ဖွင့်ပါက လက်ရှိ Local Draft ကို အစားထိုးပါမည်။ ဆက်လုပ်မလား။"
        );

        if (!confirmed) return;

        try {
            localStorage.removeItem("binhlaig-sheet-v1");

            router.push("/sheets?mode=new");
        } catch {
            setError("စာရင်းအသစ် ဖွင့်၍မရပါ။");
        }
    }

    // =====================================
    // Open Local File
    // =====================================

    async function openLocalFile(file: File) {
        if (importingRef.current) return;

        setError("");

        if (!/\.(binhlaigsheet|xlsx|csv)$/i.test(file.name)) {
            setError(
                "ဤ File အမျိုးအစားကို ဖွင့်၍မရပါ။"
            );

            return;
        }

        const confirmed = window.confirm(
            "File ဖွင့်ပါက လက်ရှိ Local Draft ကို အစားထိုးပါမည်။ ဆက်လုပ်မလား။"
        );

        if (!confirmed) return;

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
                    .put(file, "pending-free");

                transaction.oncomplete = () => resolve();

                transaction.onerror = () =>
                    reject(transaction.error);

                transaction.onabort = () =>
                    reject(transaction.error);
            });

            router.push("/sheets?mode=import");
        } catch {
            setError(
                "File ဖွင့်၍မရပါ။ ထပ်မံကြိုးစားပါ။"
            );
        } finally {
            db?.close();

            importingRef.current = false;

            setImporting(false);
        }
    }

    return (
        <main className="min-h-dvh w-full bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">

            {/* Header */}

            <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/90">

                <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">

                    <div className="flex min-w-0 items-center gap-3">

                        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
                            <FileSpreadsheet className="size-6" />
                        </div>

                        <div className="min-w-0">
                            <h1 className="truncate text-base font-semibold sm:text-lg">
                                Binhlaig Sheet
                            </h1>

                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Free Edition
                            </p>
                        </div>

                    </div>

                    <Link
                        href="/sign-in"
                        className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700"
                    >
                        <BriefcaseBusiness className="size-4" />

                        <span>Office Sign In</span>

                        <ArrowUpRight className="size-3" />
                    </Link>

                </div>

            </header>

            {/* Main Content */}

            <section className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">

                {/* Welcome */}

                <div className="mb-7">

                    <div className="mb-2 flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        <FileSpreadsheet className="size-4" />

                        FREE WORKSPACE
                    </div>

                    <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                        Your workspace
                    </h2>

                    <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                        Create and manage your spreadsheets for free.
                    </p>

                    <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        အကောင့်ဖွင့်ရန် မလိုဘဲ ကိုယ်ပိုင်စာရင်းများ
                        အခမဲ့ ရေးသားအသုံးပြုနိုင်ပါသည်။
                    </p>

                </div>

                {/* Workspace Information */}


                {/* Quick Actions */}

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

                    <button
                        type="button"
                        onClick={createNewFile}
                        disabled={importing}
                        className={`${actionClass} disabled:opacity-50`}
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

                    </button>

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
                                void openLocalFile(file);
                            }
                        }}
                    />

                    {/* Open File */}

                    <button
                        type="button"
                        disabled={importing}
                        onClick={() => fileInput.current?.click()}
                        className={`${actionClass} disabled:cursor-wait disabled:opacity-60`}
                    >

                        <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">

                            {importing ? (
                                <Loader2 className="size-6 animate-spin" />
                            ) : (
                                <FolderOpen className="size-6" />
                            )}

                        </div>

                        <div className="min-w-0 flex-1">

                            <h3 className="text-sm font-semibold">
                                {importing
                                    ? "Opening File..."
                                    : "Open File"}
                            </h3>

                            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                PC၊ Tablet သို့မဟုတ် ဖုန်းထဲမှ
                                File ဖွင့်ရန်
                            </p>

                            <p className="mt-1 text-[10px] text-slate-400">
                                .binhlaigsheet / .xlsx / .csv
                            </p>

                        </div>

                        <ChevronRight className="size-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />

                    </button>

                    <div className="mx-4 border-t border-slate-100 dark:border-slate-800 sm:mx-6" />

                    {/* Continue Editing */}

                    <Link
                        href="/sheets"
                        className="group block w-full px-4 py-5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 sm:px-6"
                    >

                        {/* Continue Editing Header */}

                        <div className="mb-4 flex items-center gap-4">

                            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">

                                <History className="size-6" />

                            </div>

                            <div className="min-w-0 flex-1">

                                <h3 className="text-sm font-semibold">
                                    Continue Editing
                                </h3>

                                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                    နောက်ဆုံးရေးသားထားသော စာရင်းကို
                                    ဆက်လက်ပြင်ဆင်ရန်
                                </p>

                            </div>

                            <ChevronRight className="size-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />

                        </div>

                        {/* Real Spreadsheet Data Preview */}

                        <SheetPreview />

                    </Link>
                </div>

                {/* Error Message */}

                {error && (
                    <div
                        role="alert"
                        className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-600 dark:border-red-900 dark:bg-red-950/30 dark:text-red-400"
                    >
                        {error}
                    </div>
                )}

                {/* Business Workspace */}

                <div className="mb-3 mt-8">
                    <h2 className="text-sm font-semibold">
                        Business Workspace
                    </h2>
                </div>

                <Link
                    href="/sign-in"
                    className="group flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-5 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800 sm:px-6"
                >

                    <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                        <BriefcaseBusiness className="size-6" />
                    </div>

                    <div className="min-w-0 flex-1">

                        <div className="flex flex-wrap items-center gap-2">

                            <h3 className="text-sm font-semibold">
                                Binhlaig Office
                            </h3>

                            <span className="rounded-md bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                                Business Edition
                            </span>

                        </div>

                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Account-based database storage
                        </p>

                    </div>

                    <ArrowUpRight className="size-4 shrink-0 text-slate-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />

                </Link>

                {/* Footer */}

                <footer className="mt-12 flex flex-col items-center justify-center gap-2 pb-6">

                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">

                        <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" />

                        Free to use · No account required

                    </div>

                    <p className="text-[10px] text-slate-400">
                        Binhlaig Sheet · Free Edition
                    </p>

                </footer>

            </section>

        </main>
    );
}