import Link from "next/link";
import { listWorkbooks, SpringApiError } from "@/lib/spring-api";
import { OfficeConfigurationError } from "@/lib/sheet-token";
import { OfficeSessionError } from "@/lib/session";

export default async function WorkbookList({ search = "", page = 0 }: { search?: string; page?: number }) {
  let result;
  try {
    const query = new URLSearchParams({ page: String(page), size: "20", search, sort: "updatedAt", direction: "desc" });
    result = await listWorkbooks(`?${query}`);
  } catch (error) {
    const known = error instanceof SpringApiError || error instanceof OfficeConfigurationError || error instanceof OfficeSessionError;
    return <section role="alert" className="mt-8 rounded-2xl border border-amber-300 p-6"><h2 className="font-semibold">Could not load cloud workbooks</h2><p className="mt-3">{known ? error.message : "Office authentication is temporarily unavailable. Please try again."}</p>
      {error instanceof SpringApiError && <p className="mt-2 text-sm">Backend response: HTTP {error.status}{error.requestId ? ` / Request ID: ${error.requestId}` : ""}</p>}
      <p className="mt-4"><Link href="/office">Retry</Link> / <Link href="/sign-in">Sign In</Link> / <Link href="/sheets">Free Editor</Link></p>
    </section>;
  }
    const href = (number: number) => `/office?${new URLSearchParams({ search, page: String(number) })}`;
    return <section className="mt-8 rounded-2xl border bg-white p-4 sm:p-6 dark:bg-slate-900">
      <h2 className="text-xl font-semibold">Workbooks</h2>
      <p className="mt-2 text-sm text-slate-500">{result.totalElements} cloud workbook{result.totalElements === 1 ? "" : "s"}</p>
      {result.content.length === 0 ? <p className="my-6">{search ? "No workbooks match your search." : "No cloud workbooks yet. Your local drafts remain in the Free Editor."}</p> :
        <ul className="mt-4 divide-y">{result.content.map(workbook => <li key={workbook.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div><p className="font-semibold">{workbook.starred ? "Starred: " : ""}{workbook.name}</p><p className="mt-1 text-sm text-slate-500">Updated {new Date(workbook.updatedAt).toISOString().replace("T", " ").slice(0, 19)} UTC / Revision {workbook.revision}</p></div>
          <Link className="text-blue-600" href={`/office/sheets/${workbook.id}`}>Open workbook</Link>
        </li>)}</ul>}
      <nav aria-label="Workbook pages" className="mt-5 flex gap-5">{!result.first && <Link href={href(page - 1)}>Previous</Link>}{!result.last && <Link href={href(page + 1)}>Next</Link>}</nav>
    </section>;
}
