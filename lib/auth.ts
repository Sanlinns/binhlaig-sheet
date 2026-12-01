



// import "server-only";

// import { betterAuth } from "better-auth";
// import { mongodbAdapter } from "@better-auth/mongo-adapter";
// import { APIError, createAuthMiddleware } from "better-auth/api";
// import { db, mongoClient } from "@/lib/mongodb";

// const adminEmail = process.env.OFFICE_ADMIN_EMAIL
//   ?.trim()
//   .toLowerCase();

// if (!adminEmail) {
//   throw new Error("OFFICE_ADMIN_EMAIL is required");
// }

// const allowLocalSignup =
//   process.env.NODE_ENV !== "production" &&
//   process.env.OFFICE_ALLOW_SIGNUP === "true";

// const useTransactions =
//   process.env.MONGODB_TRANSACTIONS === "true";

// export const auth = betterAuth({
//   appName: "Binhlaig Office",

//   database: mongodbAdapter(
//     db,
//     useTransactions ? { client: mongoClient } : {}
//   ),

//   emailAndPassword: {
//     enabled: true,

//     // Registration only allowed during local setup
//     disableSignUp: !allowLocalSignup,

//     minPasswordLength: 12,
//     maxPasswordLength: 128,
//   },

//   hooks: {
//     before: createAuthMiddleware(async (ctx) => {
//       if (ctx.path !== "/sign-up/email") {
//         return;
//       }

//       const email =
//         typeof ctx.body?.email === "string"
//           ? ctx.body.email.trim().toLowerCase()
//           : "";

//       if (!allowLocalSignup || email !== adminEmail) {
//         throw new APIError("FORBIDDEN", {
//           message: "Office registration is not allowed.",
//         });
//       }
//     }),
//   },

//   session: {
//     expiresIn: 60 * 60 * 24 * 7,
//     updateAge: 60 * 60 * 24,
//   },

//   trustedOrigins: [
//     "http://localhost:3000",
//     "https://sheet.binhlaig.com",
//   ],

//   advanced: {
//     database: {
//       joins: true,
//     },
//   },
// });

// export function isOfficeAdmin(email: string) {
//   return email.trim().toLowerCase() === adminEmail;
// }





import "server-only";

import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { APIError, createAuthMiddleware } from "better-auth/api";

import { db, mongoClient } from "@/lib/mongodb";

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

export const auth = betterAuth({
  appName: "Binhlaig Office",

  // MongoDB
  database: mongodbAdapter(
    db,
    useTransactions
      ? { client: mongoClient }
      : {}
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

// ========================================
// Office Admin Authorization
// ========================================

export function isOfficeAdmin(email: string): boolean {
  return email.trim().toLowerCase() === adminEmail;
}

