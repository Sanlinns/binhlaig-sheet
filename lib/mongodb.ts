import "server-only";
import { MongoClient } from "mongodb";
import { logDatabaseError } from "./mongo-diagnostics";

const uri = process.env.MONGODB_URI;

if (!uri) {
  throw new Error("MONGODB_URI is not configured");
}

type Connection = { client: MongoClient; pending?: Promise<MongoClient> };
const runtime = globalThis as typeof globalThis & { officeMongo?: Connection };

// Shared across server bundles in production too. Never close after a request.
export async function getMongoClient(): Promise<MongoClient> {
  const state = runtime.officeMongo ??= {
    client: new MongoClient(uri!, { serverSelectionTimeoutMS: 10000, maxPoolSize: 10 }),
  };
  if (!state.pending) {
    // Explicit connect serializes adapter index setup and reads behind readiness.
    // The driver reuses an open topology and reconnects a closed one here.
    state.pending = state.client.connect().catch(async (error: unknown) => {
      logDatabaseError("connect", error);
      await state.client.close().catch(() => undefined);
      if (runtime.officeMongo === state) runtime.officeMongo = undefined;
      throw error;
    }).finally(() => { state.pending = undefined; });
  }
  return state.pending;
}

export function getMongoDatabase(client: MongoClient) {
  return client.db(process.env.MONGODB_DB || "binhlaig_office");
}
