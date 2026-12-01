// import { Suspense } from "react";
// import { headers } from "next/headers";
// import { redirect } from "next/navigation";

// import { auth, isOfficeAdmin } from "@/lib/auth";
// import SheetEditor from "@/components/sheet/SheetEditor";

// interface PageProps {
//   searchParams: Promise<{
//     mode?: string;
//   }>;
// }

// export default function OfficeSheetsPage({
//   searchParams,
// }: PageProps) {
//   return (
//     <Suspense fallback={<LoadingSheet />}>
//       <OfficeSheetContent
//         searchParams={searchParams}
//       />
//     </Suspense>
//   );
// }

// async function OfficeSheetContent({
//   searchParams,
// }: PageProps) {
//   const session = await auth.api.getSession({
//     headers: await headers(),
//   });

//   if (!session?.user?.id) {
//     redirect("/sign-in");
//   }

//   if (!isOfficeAdmin(session.user.email)) {
//     redirect("/sign-in?error=unauthorized");
//   }

//   const params = await searchParams;

//   return (
//     <SheetEditor
//       key={`${session.user.id}-${params.mode ?? "new"}`}
//       mode="cloud"
//       userId={session.user.id}
//       importMode={params.mode === "import"}
//     />
//   );
// }

// function LoadingSheet() {
//   return (
//     <main className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-slate-950">
//       <div className="flex flex-col items-center gap-4">
//         <div className="size-10 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />

//         <h2 className="text-lg font-semibold">
//           Binhlaig Office
//         </h2>

//         <p className="text-sm text-slate-500">
//           Loading spreadsheet...
//         </p>
//       </div>
//     </main>
//   );
// }




import { Suspense } from "react";
import Link from "next/link";
import SheetEditor from "@/components/sheet/SheetEditor";
import { getOfficeFile, isWorkbookId, officeReadMessage, requireOfficeSession } from "@/lib/office-server";

type Props = { searchParams: Promise<{ mode?: string | string[]; id?: string | string[] }> };

export default function OfficeSheetsPage({ searchParams }: Props) {
  return <Suspense fallback={<LoadingSheet />}><OfficeContent searchParams={searchParams} /></Suspense>;
}

async function OfficeContent({ searchParams }: Props) {
  const session = await requireOfficeSession();
  const params = await searchParams;
  if (params.mode === "open") {
    if (!isWorkbookId(params.id)) return <OpenError message="Select a saved file from Office Files." />;
    let workbook;
    try {
      workbook = await getOfficeFile(session.user.id, params.id);
    } catch (error) {
      return <OpenError message={officeReadMessage(error)} />;
    }
    return <SheetEditor key={`${session.user.id}-${workbook.id}`} mode="cloud" userId={session.user.id} initialWorkbook={workbook} />;
  }
  return <SheetEditor key={`${session.user.id}-${params.mode === "import" ? "import" : "new"}`} mode="cloud" userId={session.user.id} importMode={params.mode === "import"} />;
}

function OpenError({ message }: { message: string }) {
  return <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-5 dark:bg-slate-950"><div role="alert" className="max-w-md rounded-xl border bg-white p-6 dark:border-slate-700 dark:bg-slate-900"><h1 className="font-semibold">Could not open file</h1><p className="mt-2 text-sm text-slate-500">{message}</p><Link href="/office/files" className="mt-4 inline-block text-sm font-medium text-blue-600">Back to Office Files</Link></div></main>;
}

function LoadingSheet() {
  return <main className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-slate-950"><div role="status" className="flex flex-col items-center gap-4"><div className="size-10 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" /><p className="text-sm text-slate-500">Loading spreadsheet...</p></div></main>;
}
