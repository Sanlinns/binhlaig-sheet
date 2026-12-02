"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import {
  Trash2,
  FileSpreadsheet,
  AlertTriangle,
  Loader2,
  AlertCircle,
} from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";

interface DeleteWorkbookDialogProps {
  workbookId: string;
  workbookName: string;
}

export default function DeleteWorkbookDialog({
  workbookId,
  workbookName,
}: DeleteWorkbookDialogProps) {

  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [error, setError] = useState("");

  const deletingRef = useRef(false);

  // ========================================
  // Delete Workbook
  // ========================================

  async function deleteWorkbook() {

    if (deletingRef.current || deleted) return;

    deletingRef.current = true;

    setDeleting(true);
    setError("");

    try {

      const response = await fetch(
        "/api/office/files/delete",
        {
          method: "DELETE",

          headers: {
            "Content-Type": "application/json",
          },

          credentials: "same-origin",

          cache: "no-store",

          body: JSON.stringify({
            id: workbookId,
          }),
        }
      );

      if (!response.ok) {

        const result = await response
          .json()
          .catch(() => null);

        throw new Error(
          typeof result?.message === "string"
            ? result.message
            : "စာရင်းကို ဖျက်၍မရပါ။"
        );

      }

      setDeleted(true);

      setOpen(false);

      // Reload server-side file list
      router.refresh();

    } catch (error) {

      setError(
        error instanceof Error
          ? error.message
          : "စာရင်းကို ဖျက်၍မရပါ။"
      );

    } finally {

      deletingRef.current = false;

      setDeleting(false);

    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!deletingRef.current) {
          setOpen(value);

          if (value) setError("");
        }
      }}
    >

      {/* Delete Trigger */}

      <DialogTrigger asChild>

        <button
          type="button"
          disabled={deleting || deleted}
          aria-label={`Delete ${workbookName}`}
          title="Delete File"
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-red-500/20 bg-red-500/5 px-3 text-xs font-medium text-red-600 transition-colors hover:border-red-500/40 hover:bg-red-500/15 disabled:opacity-50 dark:text-red-400 sm:text-sm"
        >

          <Trash2 className="size-4" />

          <span className="hidden lg:inline">
            Delete
          </span>

        </button>

      </DialogTrigger>

      {/* Confirmation Dialog */}

      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950 sm:max-w-md">

        <DialogHeader>

          <div className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400">

            <Trash2 className="size-7" />

          </div>

          <DialogTitle className="text-lg">
            Delete Spreadsheet?
          </DialogTitle>

          <DialogDescription className="leading-relaxed">
            ရွေးချယ်ထားသော စာရင်းဖိုင်ကို
            အပြီးတိုင် ဖျက်ရန် သေချာပါသလား။
          </DialogDescription>

        </DialogHeader>

        {/* Workbook Information */}

        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">

          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">

            <FileSpreadsheet className="size-6" />

          </div>

          <div className="min-w-0">

            <p className="break-words text-sm font-semibold">

              {workbookName}

            </p>

            <p className="mt-1 text-xs text-slate-500">

              .binhlaigsheet

            </p>

          </div>

        </div>

        {/* Warning */}

        <div className="flex items-start gap-3 rounded-xl bg-amber-500/10 p-4 text-amber-700 dark:text-amber-400">

          <AlertTriangle className="mt-0.5 size-5 shrink-0" />

          <div className="space-y-2 text-xs leading-relaxed">

            <p className="font-semibold">
              Important Notice
            </p>

            <p>
              ဤစာရင်းဖိုင်ကို ဖျက်လိုက်ပါက
              ပုံမှန် File List မှ ပြန်လည်ရယူနိုင်တော့မည်
              မဟုတ်ပါ။
            </p>

            <p>
              ချိတ်ဆက်ထားသော Share Links များကိုလည်း
              အသုံးပြုနိုင်တော့မည် မဟုတ်ပါ။
            </p>

          </div>

        </div>

        {/* Error Message */}

        {error && (

          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400"
          >

            <AlertCircle className="size-4 shrink-0" />

            {error}

          </div>

        )}

        {/* Dialog Actions */}

        <div className="grid grid-cols-2 gap-3">

          <button
            type="button"
            disabled={deleting}
            onClick={() => setOpen(false)}
            className="flex h-11 items-center justify-center rounded-xl border border-slate-200 text-sm font-medium transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-800 dark:hover:bg-slate-900"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={deleting || deleted}
            onClick={() => void deleteWorkbook()}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-red-600 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >

            {deleting ? (

              <>
                <Loader2 className="size-4 animate-spin" />

                Deleting...
              </>

            ) : (

              <>
                <Trash2 className="size-4" />

                Delete File
              </>

            )}

          </button>

        </div>

      </DialogContent>

    </Dialog>
  );
}