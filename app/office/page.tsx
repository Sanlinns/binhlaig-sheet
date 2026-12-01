import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import SignOutButton from "@/components/auth/sign-out-button";

export default async function OfficePage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  return (
    <main className="min-h-screen bg-slate-50 p-6 dark:bg-slate-950">
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">
              Binhlaig Office
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Welcome, {session?.user.name}
            </p>
          </div>

          <SignOutButton />
        </header>

        <div className="mt-8 rounded-2xl border bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-semibold">
            Office Dashboard
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Your office workspace is ready.
          </p>
        </div>
      </div>
    </main>
  );
}