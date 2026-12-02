// Never log raw messages/stacks: they can contain credentials and user data.
export class DatabaseUnavailableError extends Error {
  constructor() { super("Database temporarily unavailable"); }
}

export function describeDatabaseError(error: unknown) {
  const seen = new Set<unknown>();
  function inspect(value: unknown, depth = 0): object {
    if (!value || typeof value !== "object" || seen.has(value) || depth > 5) return {};
    seen.add(value);
    const e = value as { name?: string; code?: unknown; message?: string; cause?: unknown; reason?: { servers?: Map<unknown, { error?: unknown }> } };
    const message = typeof e.message === "string" ? e.message : "";
    const code = e.code;
    const category = /Topology.*closed/i.test(message) ? "closed-topology"
      : code === 18 || /authentication failed|bad auth/i.test(message) ? "authentication"
      : code === 13 ? "database-permissions"
      : /ENOTFOUND|EAI_AGAIN|ESERVFAIL|querySrv|queryTxt/i.test(`${code} ${message}`) ? "dns"
      : /TLS|SSL|certificate/i.test(`${code} ${message}`) ? "tls"
      : /IP.*(access|allow)|whitelist|allowlist/i.test(message) ? "ip-access-restriction"
      : /index/i.test(message) ? "index-setup"
      : /ECONNREFUSED|ETIMEDOUT|timed out|server selection/i.test(`${code} ${message}`) ? "network-or-ip-access"
      : "database";
    return {
      category,
      name: /^Mongo[A-Za-z]+Error$/.test(e.name ?? "") ? e.name : "Error",
      code: typeof code === "number" ? code : typeof code === "string" && /^(E[A-Z_]+|ERR_TLS_[A-Z_]+|CERT_[A-Z_]+|DEPTH_ZERO_SELF_SIGNED_CERT)$/.test(code) ? code : undefined,
      cause: e.cause ? inspect(e.cause, depth + 1) : undefined,
      servers: e.reason?.servers instanceof Map
        ? [...e.reason.servers.values()].map((server, index) => ({ server: index + 1, error: inspect(server.error, depth + 1) }))
        : undefined,
    };
  }
  return inspect(error);
}

export function logDatabaseError(operation: string, error: unknown) {
  console.error("[office-database]", { operation, ...describeDatabaseError(error) });
}
