import "server-only";

import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { APIError, createAuthMiddleware } from "better-auth/api";

import { getMongoClient, getMongoDatabase } from "@/lib/mongodb";
import { logDatabaseError } from "@/lib/mongo-diagnostics";
import type { MongoClient } from "mongodb";

// ========================================
// Environment Configuration
// ========================================

const adminEmail = process.env.OFFICE_ADMIN_EMAIL
  ?.trim()
  .toLowerCase();

if (!adminEmail) {
  throw new Error("OFFICE_ADMIN_EMAIL is required");
}

const isProduction = process.env.NODE_ENV === "production";

const allowLocalSignup =
  !isProduction &&
  process.env.OFFICE_ALLOW_SIGNUP === "true";

const useTransactions =
  process.env.MONGODB_TRANSACTIONS === "true";

// ========================================
// Better Auth Configuration
// ========================================

function createAuth(mongoClient: MongoClient) {
  return betterAuth({
    appName: "Binhlaig Office",
    logger: {
      log(level, message, ...args) {
        // Better Auth and adapter logs can include raw Mongo errors or user data.
        logDatabaseError(`auth-${level}`, args.find(value => value instanceof Error) ?? new Error(message));
      },
    },

    // MongoDB
    database: mongodbAdapter(
      getMongoDatabase(mongoClient),
      { client: mongoClient, transaction: useTransactions }
    ),

    // Email & Password
    emailAndPassword: {
      enabled: true,

      // Only allow initial admin signup
      // during local development
      disableSignUp: !allowLocalSignup,

      minPasswordLength: 12,
      maxPasswordLength: 128,
    },

    // Registration Security
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email") {
          return;
        }

        const email =
          typeof ctx.body?.email === "string"
            ? ctx.body.email.trim().toLowerCase()
            : "";

        if (!allowLocalSignup) {
          throw new APIError("FORBIDDEN", {
            message: "Office registration is disabled.",
          });
        }

        if (email !== adminEmail) {
          throw new APIError("FORBIDDEN", {
            message: "This email is not allowed to register.",
          });
        }
      }),
    },

    // Session: 7 days
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },

    trustedOrigins: [
      "http://localhost:3000",
      "https://sheet.binhlaig.com",
    ],

    // MongoDB Adapter Options
    advanced: {
      database: {
        joins: true,
      },
    },
  });
}

type Auth = ReturnType<typeof createAuth>;
const runtime = globalThis as typeof globalThis & { officeAuth?: { client: MongoClient; auth: Auth } };

export async function getAuth(): Promise<Auth> {
  const client = await getMongoClient();
  if (runtime.officeAuth?.client !== client) {
    runtime.officeAuth = { client, auth: createAuth(client) };
    // A rebuilt topology also needs fresh adapter index state: closed-topology
    // failures are not among this adapter version's transient index retries.
    client.once("topologyClosed", () => {
      if (runtime.officeAuth?.client === client) runtime.officeAuth = undefined;
    });
  }
  // Context initialization starts adapter index setup only after connect succeeded.
  const current = runtime.officeAuth;
  try {
    await current.auth.$context;
    if (runtime.officeAuth !== current) throw new Error("MongoDB topology changed during auth initialization");
    return current.auth;
  } catch (error) {
    if (runtime.officeAuth === current) runtime.officeAuth = undefined;
    logDatabaseError("auth-initialization", error);
    throw error;
  }
}

// ========================================
// Office Admin Authorization
// ========================================

export function isOfficeAdmin(email: string): boolean {
  return email.trim().toLowerCase() === adminEmail;
}

