import Link from "next/link";
import { sheetIntegrationBlocker } from "@/lib/spring-api";
export default function UnavailableWorkbooks({ title = "Recent workbooks" }: { title?: string }) {
  return <section className="mt-8 rounded-2xl border bg-white p-6 dark:bg-slate-900">
    <h2 className="text-xl font-semibold">{title}</h2>
    <p role="alert" className="my-4 rounded-xl bg-amber-50 p-4 text-amber-900">{sheetIntegrationBlocker}</p>
    <p className="text-sm text-slate-500">No workbook list has been loaded. Local drafts stay in this browser and are never uploaded automatically.</p>
    <div className="mt-5 flex flex-wrap gap-3">{["New Sheet", "Import Excel", "Import Local Draft", "Search"].map(label => <button key={label} disabled title="Requires a verified Sheet API" className="rounded-lg border px-4 py-2 opacity-50">{label}</button>)}</div>
    <p className="mt-6"><Link className="text-blue-600" href="/sheets">Open Free Editor</Link></p>
  </section>;
}
