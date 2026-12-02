"use client";

export default function OfficeUnavailable() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-6 text-slate-900 dark:bg-slate-950 dark:text-white">
      <div role="alert" className="max-w-md space-y-4 text-center">
        <h1 className="text-xl font-semibold">Office temporarily unavailable</h1>
        <p>We cannot validate your session because the database is unavailable. Please try again shortly.</p>
        <button className="rounded bg-blue-600 px-4 py-2 text-white" onClick={() => window.location.reload()}>Retry</button>
      </div>
    </main>
  );
}
