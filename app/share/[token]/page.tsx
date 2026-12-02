import { Suspense } from "react";
import type { Metadata } from "next";
import { FileSpreadsheet, Loader2, ShieldAlert } from "lucide-react";
import SheetEditor from "@/components/sheet/SheetEditor";

export const metadata: Metadata = {
  title: "Shared Spreadsheet | Binhlaig Office",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

type Props = { params: Promise<{ token: string }> };
type Permission = "VIEW" | "EDIT";
type Workbook = { id: string; name: string; revision: number; data: unknown; permission: Permission };
type Result = { ok: true; workbook: Workbook } | { ok: false; message: string };

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function getSharedWorkbook(token: string): Promise<Result> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return { ok: false, message: "Share Link မမှန်ပါ။" };
  }
  const base = process.env.SPRING_API_URL?.trim();
  if (!base) return { ok: false, message: "Workbook service configuration is missing." };
  try {
    const response = await fetch(`${base.replace(/\/+$/, "")}/api/sheet/public/${encodeURIComponent(token)}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      return { ok: false, message: [403, 404, 410].includes(response.status)
        ? "Share Link ပိတ်ထားခြင်း၊ သက်တမ်းကုန်ခြင်း သို့မဟုတ် အသုံးပြုခွင့်မရှိခြင်း ဖြစ်နိုင်ပါသည်။"
        : `Workbook service error (HTTP ${response.status}).` };
    }
    const result: unknown = await response.json();
    if (!isObject(result) || typeof result.id !== "string" || !result.id ||
        typeof result.name !== "string" || typeof result.revision !== "number" ||
        !Number.isSafeInteger(result.revision) || result.revision < 0 ||
        (result.permission !== "VIEW" && result.permission !== "EDIT") ||
        !isObject(result.data) || result.data.type !== "binhlaig-sheet" ||
        result.data.version !== 1 || !Array.isArray(result.data.sheets) || !result.data.sheets.length) {
      return { ok: false, message: "Backend workbook response format မမှန်ပါ။" };
    }
    return { ok: true, workbook: {
      id: result.id, name: result.name, revision: result.revision,
      permission: result.permission, data: result.data,
    } };
  } catch {
    return { ok: false, message: "Spring Boot API သို့ ချိတ်ဆက်၍ မရပါ။" };
  }
}

export default function SharedPage({ params }: Props) {
  return <Suspense fallback={<div role="status" className="flex min-h-dvh items-center justify-center gap-3"><Loader2 className="size-5 animate-spin" /> Opening shared workbook...</div>}>
    <SharedContent params={params} />
  </Suspense>;
}

async function SharedContent({ params }: Props) {
  const { token } = await params;
  const result = await getSharedWorkbook(token);
  if (!result.ok) {
    return <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
      <section role="alert" className="w-full max-w-md rounded-2xl border bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <ShieldAlert className="mx-auto mb-4 size-10 text-red-500" />
        <h1 className="text-lg font-semibold">Unable to open shared workbook</h1>
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{result.message}</p>
      </section>
    </main>;
  }
  const { workbook } = result;
  return <main className="flex h-dvh w-full flex-col overflow-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
    <header className="flex shrink-0 items-center gap-3 border-b px-4 py-3 dark:border-slate-800">
      <div className="rounded-xl bg-blue-600 p-2.5 text-white"><FileSpreadsheet className="size-5" /></div>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-sm font-semibold">{workbook.name}</h1>
        <p className="text-xs text-slate-500">Binhlaig Office · Shared Workbook</p>
      </div>
      <span className="shrink-0 text-xs font-medium text-blue-600 dark:text-blue-400">{workbook.permission === "EDIT" ? "Guest Editor" : "View Only"}</span>
    </header>
    <div className="relative min-h-0 flex-1 overflow-auto">
      <SheetEditor
        key={`shared-${token}-${workbook.id}`}
        mode="shared"
        importMode={false}
        shareToken={token}
        permission={workbook.permission}
        initialWorkbook={{ id: workbook.id, name: workbook.name, revision: workbook.revision, data: workbook.data }}
      />
    </div>
  </main>;
}
