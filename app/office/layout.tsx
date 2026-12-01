import { Suspense } from "react";
import { requireOfficeSession } from "@/lib/session";
async function ProtectedOffice({ children }: { children: React.ReactNode }) {
  await requireOfficeSession();
  return <>{children}</>;
}
export default function OfficeLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<p className="p-6">Loading Office...</p>}><ProtectedOffice>{children}</ProtectedOffice></Suspense>;
}
