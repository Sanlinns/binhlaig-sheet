"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
type DeviceSession = { token: string; userAgent?: string | null; createdAt: Date; expiresAt: Date };
export default function Sessions() {
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [status, setStatus] = useState("Loading sessions...");
  const [busy, setBusy] = useState(false);
  async function load() {
    try {
      const result = await authClient.listSessions();
      if (result.error) throw new Error(result.error.message);
      setSessions(result.data ?? []); setStatus("");
    } catch { setStatus("Could not load sessions. Please sign in again if your session expired."); }
  }
  useEffect(() => {
    let cancelled = false;
    authClient.listSessions().then(result => {
      if (cancelled) return;
      if (result.error) { setStatus("Could not load sessions. Please sign in again."); return; }
      setSessions(result.data ?? []); setStatus("");
    }).catch(() => { if (!cancelled) setStatus("Could not load sessions."); });
    return () => { cancelled = true; };
  }, []);
  async function revoke(token: string) {
    if (!window.confirm("Revoke this session? Unsaved work on that device may need recovery.")) return;
    setBusy(true);
    try {
      const result = await authClient.revokeSession({ token });
      if (result.error) throw new Error(result.error.message);
      await load();
    } catch { setStatus("Session revocation failed."); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-3xl p-6"><h1 className="text-2xl font-bold">Account sessions</h1><p role="status" className="my-4">{status}</p>
    <ul className="space-y-4">{sessions.map((session, index) => <li key={index} className="rounded-xl border p-4"><p>{session.userAgent || "Unknown device"}</p><p className="my-2 text-sm">Expires: {new Date(session.expiresAt).toLocaleString()}</p><button className="text-red-600" disabled={busy} onClick={() => void revoke(session.token)}>Revoke session</button></li>)}</ul>
    <p className="mt-6"><Link href="/office">Back to Office</Link> ? <Link href="/sign-in">Sign In</Link></p>
  </main>;
}
