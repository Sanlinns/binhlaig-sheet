import { Suspense } from "react";
import SheetEditor from "@/components/sheet/SheetEditor";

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
  const params = await searchParams;

  return (
    <SheetEditor
      key={params.mode ?? "continue"}
      mode="local"
      importMode={params.mode === "import"}
    />
  );
}

function LoadingSheet() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-slate-950">

      <div className="flex flex-col items-center gap-4">

        <div className="size-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />

        <h2 className="text-lg font-semibold">
          Binhlaig Sheet
        </h2>

        <p className="text-sm text-slate-500">
          Loading spreadsheet...
        </p>

      </div>

    </main>
  );
}