"use client";

import { useRef, useState } from "react";

import {
  Share2,
  FileSpreadsheet,
  Copy,
  Check,
  Plus,
  Trash2,
  Eye,
  Pencil,
  Link2Off,
  Link2,
  Loader2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";

type Permission = "VIEW" | "EDIT";

type ShareItem = {
  id: string;
  workbookId: string;
  permission: Permission;
  enabled: boolean;
  recoverable: boolean;
  expiresAt: string | null;
  createdAt: string | null;
};

type Props = {
  workbookId: string;
  workbookName: string;
};

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

async function readResponse(response: Response) {
  const result = await response.json().catch(() => null);

  if (!response.ok || !result) {
    throw new Error(
      typeof result?.message === "string"
        ? result.message
        : `Request failed: HTTP ${response.status}`
    );
  }

  return result;
}

function formatDate(value: string | null) {
  if (!value) return "No expiration";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Tokyo",
  }).format(date) + " JST";
}

export default function ShareWorkbookDialog({
  workbookId,
  workbookName,
}: Props) {
  const [open, setOpen] = useState(false);

  const [shares, setShares] = useState<ShareItem[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [linkErrors, setLinkErrors] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(false);

  const [busy, setBusy] = useState(false);

  const busyRef = useRef(false);

  const loadVersion = useRef(0);

  const [permission, setPermission] =
    useState<Permission>("EDIT");

  const [expiresIn, setExpiresIn] = useState("7");
  const [renewPeriods, setRenewPeriods] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");

  const [error, setError] = useState("");

  const [copiedId, setCopiedId] = useState("");

  const [currentLink, setCurrentLink] = useState("");

  const [currentLinkId, setCurrentLinkId] = useState("");

  const [deleteId, setDeleteId] = useState<string | null>(
    null
  );

  // ========================================
  // Load Existing Share Links
  // ========================================

  async function loadShares() {
    const version = ++loadVersion.current;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/office/shares?workbookId=${encodeURIComponent(workbookId)}`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(15000),
        }
      );

      const result = await readResponse(response);

      if (!Array.isArray(result.shares)) {
        throw new Error("Invalid share list.");
      }

      const items: ShareItem[] = result.shares;
      // Only authenticated owner requests retrieve stored tokens. Never create here.
      const urls: Record<string, string> = {};
      const errors: Record<string, string> = {};
      for (let i = 0; i < items.length; i += 4) {
        if (version !== loadVersion.current) return;
        await Promise.all(items.slice(i, i + 4).map(async (share) => {
          try {
            urls[share.id] = await fetchExistingLink(share.id);
          } catch (err) {
            errors[share.id] = err instanceof Error ? err.message : "Link unavailable.";
          }
        }));
      }
      if (version === loadVersion.current) {
        setShares(items);
        setLinks(urls);
        setLinkErrors(errors);
        if (currentLinkId && !items.some(item => item.id === currentLinkId)) {
          setCurrentLink("");
          setCurrentLinkId("");
          setCopiedId("");
        }
      }

    } catch (error) {
      if (version === loadVersion.current) {
        setLinks({});
        setLinkErrors({});
        setError(
          error instanceof Error
            ? error.message
            : "Share Links ဖတ်၍မရပါ။"
        );
      }

    } finally {
      if (version === loadVersion.current) {
        setLoading(false);
      }
    }
  }

  // ========================================
  // Mutation Helper
  // ========================================

  async function runAction(action: () => Promise<void>) {
    if (busyRef.current) return;

    busyRef.current = true;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      await action();

    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Action မအောင်မြင်ပါ။"
      );

    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  // ========================================
  // Generate Share URL
  // ========================================

  function makeShareUrl(token: unknown) {
    if (
      typeof token !== "string" ||
      !TOKEN_PATTERN.test(token)
    ) {
      throw new Error("Invalid share token.");
    }

    return new URL(
      `/share/${encodeURIComponent(token)}`,
      window.location.origin
    ).toString();
  }

  // ========================================
  // Create New Link
  // ========================================

  function createShareLink() {
    return runAction(async () => {
      const response = await fetch(
        "/api/office/shares",
        {
          method: "POST",

          credentials: "same-origin",

          headers: {
            "Content-Type": "application/json",
          },

          cache: "no-store",

          redirect: "error",
          signal: AbortSignal.timeout(15000),

          body: JSON.stringify({
            workbookId,
            permission,

            expiresInDays:
              expiresIn === "never"
                ? null
                : Number(expiresIn),
          }),
        }
      );

      const result = await readResponse(response);

      setCurrentLink(makeShareUrl(result.token));

      setCurrentLinkId(result.id);

      setCopiedId("");

      await loadShares();
    });
  }

  // ========================================
  // Copy Link
  // ========================================

  async function copyText(id: string, link: string) {
    setCurrentLink(link);
    setCurrentLinkId(id);
    setCopiedId("");
    setError("");

    try {
      await navigator.clipboard.writeText(link);

      setCopiedId(id);

    } catch {
      setError(
        "Auto Copy မရပါ။ အောက်တွင် ဖော်ပြထားသော Link ကို Manual Copy လုပ်ပါ။"
      );
    }
  }

  async function fetchExistingLink(id: string) {
    const params = new URLSearchParams({ action: "token", shareId: id });
    const response = await fetch(`/api/office/shares?${params}`, {
      method: "GET", credentials: "same-origin", cache: "no-store",
      redirect: "error", signal: AbortSignal.timeout(15000),
    });
    const result = await readResponse(response);
    if (typeof result.id !== "string" || result.id.toLowerCase() !== id.toLowerCase()) {
      throw new Error("Invalid share token response.");
    }
    return makeShareUrl(result.token);
  }

  function copyExistingLink(share: ShareItem) {
    return runAction(async () => {
      const link = links[share.id] || await fetchExistingLink(share.id);
      setLinks(previous => ({ ...previous, [share.id]: link }));
      setLinkErrors(previous => { const next = { ...previous }; delete next[share.id]; return next; });
      await copyText(share.id, link);
    });
  }

  // ========================================
  // Enable / Disable
  // ========================================

  function toggleShare(share: ShareItem) {
    return runAction(async () => {
      const response = await fetch(
        "/api/office/shares",
        {
          method: "PATCH",

          credentials: "same-origin",

          headers: {
            "Content-Type": "application/json",
          },

          cache: "no-store",

          redirect: "error",
          signal: AbortSignal.timeout(15000),

          body: JSON.stringify({
            id: share.id,
            enabled: !share.enabled,
          }),
        }
      );

      if (!response.ok) await readResponse(response);

      setShares(previous => previous.map(item => item.id === share.id ? { ...item, enabled: !share.enabled } : item));
      await loadShares();
    });
  }

  // ========================================
  // Renew Existing Share (same token)
  // ========================================

  function renewShare(share: ShareItem) {
    const period = renewPeriods[share.id] ?? "7";
    return runAction(async () => {
      const response = await fetch("/api/office/shares", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          id: share.id,
          expiresInDays: period === "never" ? null : Number(period),
        }),
      });
      if (!response.ok) await readResponse(response);
      await loadShares();
      setNotice("သက်တမ်းတိုးရန် Request အောင်မြင်ပါသည်။ မူလ Link မပြောင်းပါ။");
    });
  }

  // ========================================
  // Permanently Revoke Share
  // ========================================

  function deleteShare(id: string) {
    return runAction(async () => {
      const response = await fetch(
        `/api/office/shares?id=${encodeURIComponent(id)}`,
        {
          method: "DELETE",

          credentials: "same-origin",

          cache: "no-store",

          redirect: "error",
          signal: AbortSignal.timeout(15000),
        }
      );

      if (!response.ok) await readResponse(response);

      if (currentLinkId === id) {
        setCurrentLink("");
        setCurrentLinkId("");
        setCopiedId("");
      }

      setDeleteId(null);
      setLinks(previous => { const next = { ...previous }; delete next[id]; return next; });
      setLinkErrors(previous => { const next = { ...previous }; delete next[id]; return next; });

      setShares((previous) =>
        previous.filter((item) => item.id !== id)
      );

      await loadShares();
    });
  }

  // ========================================
  // Dialog
  // ========================================

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (busyRef.current) return;

        setOpen(value);

        if (value) {
          void loadShares();
        } else {
          ++loadVersion.current;

          setError("");
          setNotice("");
          setLoading(false);
          setShares([]);
          setLinks({});
          setLinkErrors({});
          setRenewPeriods({});
          setDeleteId(null);
          setCurrentLink("");
          setCurrentLinkId("");
          setCopiedId("");
        }
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-medium transition-colors hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          <Share2 className="size-4" />

          <span className="hidden sm:inline">
            Share
          </span>
        </button>
      </DialogTrigger>

      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl bg-white p-5 dark:bg-slate-950 sm:max-w-lg">

        <DialogHeader>
          <DialogTitle>
            Share Spreadsheet
          </DialogTitle>

          <DialogDescription>
            Share Links များ ထုတ်ခြင်း၊
            ပြန်လည် Copy လုပ်ခြင်းနှင့်
            စီမံခန့်ခွဲခြင်း။
          </DialogDescription>
        </DialogHeader>

        {/* File Information */}

        <div className="flex items-center gap-3 rounded-xl border p-3 dark:border-slate-800">

          <div className="rounded-lg bg-emerald-500/10 p-3 text-emerald-600 dark:text-emerald-400">

            <FileSpreadsheet className="size-6" />

          </div>

          <div className="min-w-0">

            <p className="break-words text-sm font-semibold">
              {workbookName}
            </p>

            <p className="text-xs text-slate-500">
              .binhlaigsheet
            </p>

          </div>
        </div>

        {/* Error Message */}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400"
          >
            <AlertCircle className="size-4 shrink-0" />
            {error}
          </div>
        )}

        {notice && (
          <p role="status" className="rounded-lg bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-400">{notice}</p>
        )}

        {/* Current Link */}

        {currentLink && (
          <div className="space-y-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">

            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              Share Link
            </p>

            <input
              readOnly
              value={currentLink}
              onFocus={(event) =>
                event.currentTarget.select()
              }
              className="w-full rounded-lg border bg-white p-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-900"
            />

            <div className="flex flex-wrap gap-2">

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void copyText(
                    currentLinkId,
                    currentLink
                  )
                }
                className="flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700"
              >
                {copiedId === currentLinkId ? (
                  <Check className="size-4" />
                ) : (
                  <Copy className="size-4" />
                )}

                {copiedId === currentLinkId
                  ? "Copied"
                  : "Copy Link"}

              </button>

              <a
                href={currentLink}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border px-3 py-2 text-xs font-medium dark:border-slate-700"
              >
                Open Link
              </a>

            </div>

          </div>
        )}

        {/* Existing Links */}

        <section className="space-y-3">

          <div className="flex items-center justify-between">

            <h3 className="text-sm font-semibold">
              Existing Share Links ({shares.length})
            </h3>

            <button
              type="button"
              disabled={loading || busy}
              onClick={() => void loadShares()}
              className="rounded-lg border p-2 dark:border-slate-700"
              aria-label="Refresh share links"
            >
              <RefreshCw
                className={`size-4 ${
                  loading ? "animate-spin" : ""
                }`}
              />
            </button>

          </div>

          {loading ? (

            <div className="flex items-center justify-center gap-2 p-6 text-sm text-slate-500">
              <Loader2 className="size-4 animate-spin" />
              Loading links...
            </div>

          ) : shares.length === 0 ? (

            <div className="rounded-xl border border-dashed p-6 text-center text-xs text-slate-500 dark:border-slate-800">

              <Link2 className="mx-auto mb-2 size-6" />

              No share links

            </div>

          ) : (

            shares.map((share) => {
              const expired =
                share.expiresAt !== null &&
                Date.parse(share.expiresAt) <= Date.now();

              const active = share.enabled && !expired;

              // Copying is an owner operation, independent of guest access.
              const period = renewPeriods[share.id] ?? "7";

              return (
                <div
                  key={share.id}
                  className="space-y-3 rounded-xl border p-3 dark:border-slate-800"
                >
                  <div className="flex items-center gap-3">

                    <div
                      className={`rounded-lg p-2.5 ${
                        share.permission === "EDIT"
                          ? "bg-emerald-500/10 text-emerald-600"
                          : "bg-blue-500/10 text-blue-600"
                      }`}
                    >
                      {share.permission === "EDIT" ? (
                        <Pencil className="size-5" />
                      ) : (
                        <Eye className="size-5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">

                      <p className="text-sm font-semibold">

                        {share.permission === "EDIT"
                          ? "Editor Link"
                          : "Viewer Link"}

                      </p>

                      <p className="text-xs text-slate-500">

                        {formatDate(share.expiresAt)}

                      </p>

                    </div>

                    <span
                      className={`rounded-md px-2 py-1 text-[10px] font-semibold ${
                        active
                          ? "bg-emerald-500/10 text-emerald-600"
                          : "bg-slate-500/10 text-slate-500"
                      }`}
                    >
                      {expired
                        ? "Expired"
                        : share.enabled
                          ? "Active"
                          : "Disabled"}
                    </span>

                  </div>

                  {links[share.id] ? (
                    <input readOnly value={links[share.id]} aria-label="Existing share URL"
                      onFocus={event => event.currentTarget.select()}
                      className="w-full rounded-lg border bg-slate-50 p-2 text-xs dark:border-slate-700 dark:bg-slate-900" />
                  ) : linkErrors[share.id] ? (
                    <p className="text-xs text-amber-700 dark:text-amber-400">{linkErrors[share.id]}</p>
                  ) : null}

                  {!active && (
                    <p className="rounded-lg bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-400">
                      Token ရရှိနိုင်ပါက Copy လုပ်နိုင်သော်လည်း {expired ? "သက်တမ်းမတိုးမချင်း" : "Enable မလုပ်မချင်း"} စာရင်းဖွင့်၍မရပါ။
                    </p>
                  )}

                  {/* Renew original link */}
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Renew expiration"
                      value={period}
                      disabled={busy}
                      onChange={event => setRenewPeriods(previous => ({ ...previous, [share.id]: event.target.value }))}
                      className="h-9 min-w-0 flex-1 rounded-lg border bg-transparent px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="1">1 Day</option>
                      <option value="7">7 Days</option>
                      <option value="30">30 Days</option>
                      <option value="never">No expiration</option>
                    </select>
                    <button type="button" disabled={busy} onClick={() => void renewShare(share)}
                      className="flex h-9 items-center gap-1.5 rounded-lg bg-blue-500/10 px-3 text-xs font-medium text-blue-600 disabled:opacity-40 dark:text-blue-400">
                      <RefreshCw className="size-3.5" /> Renew
                    </button>
                  </div>

                  {/* Link Actions */}

                  <div className="flex flex-wrap items-center gap-2">

                    <button
                      type="button"
                      disabled={busy || loading}
                      onClick={() =>
                        void copyExistingLink(share)
                      }
                      className="flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                    >

                      {copiedId === share.id ? (
                        <Check className="size-3.5" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}

                      {copiedId === share.id
                        ? "Copied"
                        : "Copy Link"}

                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void toggleShare(share)
                      }
                      className="flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium disabled:opacity-40 dark:border-slate-700"
                    >

                      {share.enabled ? (
                        <Link2Off className="size-3.5" />
                      ) : (
                        <Link2 className="size-3.5" />
                      )}

                      {share.enabled
                        ? "Disable"
                        : "Enable"}

                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setDeleteId(share.id)
                      }
                      className="ml-auto flex items-center gap-1.5 rounded-lg bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400"
                    >
                      <Trash2 className="size-3.5" />

                      Delete

                    </button>

                  </div>

                  {/* Delete Confirmation */}

                  {deleteId === share.id && (

                    <div className="space-y-3 rounded-lg border border-red-500/20 bg-red-500/5 p-3">

                      <p className="text-xs leading-relaxed text-red-600 dark:text-red-400">

                        ဒီ Share Link ကို အပြီးတိုင်
                        ပိတ်ရန် သေချာပါသလား။
                        မူလ Spreadsheet File မပျက်ပါဘူး။

                      </p>

                      <div className="flex justify-end gap-2">

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setDeleteId(null)
                          }
                          className="rounded-lg border px-3 py-2 text-xs dark:border-slate-700"
                        >
                          Cancel
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void deleteShare(share.id)
                          }
                          className="rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white"
                        >
                          {busy
                            ? "Deleting..."
                            : "Delete Link"}
                        </button>

                      </div>

                    </div>
                  )}

                </div>
              );
            })
          )}

        </section>

        {/* Create New Share */}

        <section className="space-y-3 border-t pt-4 dark:border-slate-800">

          <h3 className="text-sm font-semibold">
            Create New Share Link
          </h3>

          <div className="grid grid-cols-2 gap-3">

            <div className="space-y-1.5">

              <label
                htmlFor="share-permission"
                className="text-xs text-slate-500"
              >
                Permission
              </label>

              <select
                id="share-permission"
                value={permission}
                disabled={busy}
                onChange={(event) =>
                  setPermission(
                    event.target.value as Permission
                  )
                }
                className="h-10 w-full rounded-lg border bg-transparent px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="EDIT">Can edit</option>

                <option value="VIEW">View only</option>

              </select>

            </div>

            <div className="space-y-1.5">

              <label
                htmlFor="share-expiration"
                className="text-xs text-slate-500"
              >
                Expiration
              </label>

              <select
                id="share-expiration"
                value={expiresIn}
                disabled={busy}
                onChange={(event) =>
                  setExpiresIn(event.target.value)
                }
                className="h-10 w-full rounded-lg border bg-transparent px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="1">1 Day</option>

                <option value="7">7 Days</option>

                <option value="30">30 Days</option>

                <option value="never">
                  No expiration
                </option>

              </select>

            </div>

          </div>

          {permission === "EDIT" && (
            <p className="rounded-lg bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
              Link ရရှိသူတိုင်း မူလ Database
              စာရင်းကို ပြင်ဆင်နိုင်ပါသည်။
            </p>
          )}

          <button
            type="button"
            disabled={busy || loading}
            onClick={() => void createShareLink()}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}

            Create Share Link

          </button>

        </section>

      </DialogContent>
    </Dialog>
  );
}