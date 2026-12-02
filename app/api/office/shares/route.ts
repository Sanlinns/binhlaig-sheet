import { NextRequest, NextResponse } from "next/server";
import { createHmac } from "node:crypto";

import { getAuth, isOfficeAdmin } from "@/lib/auth";

// ==========================================
// Configuration
// ==========================================

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

const securityHeaders = {
  "Cache-Control": "no-store, private, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

type JsonObject = Record<string, unknown>;

type Permission = "VIEW" | "EDIT";

// ==========================================
// JSON Responses
// ==========================================

function jsonResponse(
  data: unknown,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: securityHeaders,
  });
}

function errorResponse(
  message: string,
  status: number
) {
  return jsonResponse(
    {
      success: false,
      message,
    },
    status
  );
}

// ==========================================
// Validation
// ==========================================

function isObject(
  value: unknown
): value is JsonObject {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function isUuid(
  value: unknown
): value is string {
  return (
    typeof value === "string" &&
    UUID_PATTERN.test(value)
  );
}

function isPermission(
  value: unknown
): value is Permission {
  return (
    value === "VIEW" ||
    value === "EDIT"
  );
}

function isExpiration(
  value: unknown
): value is number | null {
  return (
    value === null ||
    (
      typeof value === "number" &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= 365
    )
  );
}

// ==========================================
// Office Session Authentication
// ==========================================

async function authenticateOffice(
  request: NextRequest
) {
  const session = await (await getAuth()).api.getSession({
    headers: request.headers,

    query: {
      disableCookieCache: true,
    },
  });

  if (!session?.user?.id) {
    return {
      success: false as const,

      response: errorResponse(
        "Session မရှိပါ။ ပြန်လည် Login ဝင်ပါ။",
        401
      ),
    };
  }

  if (!isOfficeAdmin(session.user.email)) {
    return {
      success: false as const,

      response: errorResponse(
        "Business Edition အသုံးပြုခွင့်မရှိပါ။",
        403
      ),
    };
  }

  return {
    success: true as const,
    userId: session.user.id,
  };
}

// ==========================================
// Create Office JWT
// ==========================================

function createOfficeToken(userId: string) {
  const secretBase64 =
    process.env.OFFICE_JWT_SECRET_BASE64?.trim();

  const issuer =
    process.env.OFFICE_JWT_ISSUER?.trim();

  const audience =
    process.env.OFFICE_JWT_AUDIENCE?.trim();

  if (!secretBase64 || !issuer || !audience) {
    throw new Error(
      "Office JWT configuration is missing."
    );
  }

  const secret = Buffer.from(
    secretBase64,
    "base64"
  );

  if (secret.length < 32) {
    throw new Error(
      "Office JWT secret must be at least 32 bytes."
    );
  }

  const now = Math.floor(Date.now() / 1000);

  const header = Buffer.from(
    JSON.stringify({
      alg: "HS256",
      typ: "JWT",
    })
  ).toString("base64url");

  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,

      iss: issuer,

      aud: audience,

      iat: now,

      exp: now + 300,

      type: "OFFICE",
    })
  ).toString("base64url");

  const unsignedToken =
    `${header}.${payload}`;

  const signature = createHmac(
    "sha256",
    secret
  )
    .update(unsignedToken)
    .digest("base64url");

  return `${unsignedToken}.${signature}`;
}

// ==========================================
// Spring Boot Request
// ==========================================

async function springRequest(
  path: string,
  userId: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  body?: unknown
) {
  const apiUrl =
    process.env.SPRING_API_URL?.trim();

  if (!apiUrl) {
    throw new Error(
      "SPRING_API_URL is not configured."
    );
  }

  const officeToken =
    createOfficeToken(userId);

  const endpoint =
    `${apiUrl.replace(/\/+$/, "")}${path}`;

  return fetch(endpoint, {
    method,

    headers: {
      Accept: "application/json",

      Authorization:
        `Bearer ${officeToken}`,

      ...(body !== undefined
        ? {
            "Content-Type": "application/json",
          }
        : {}),
    },

    ...(body !== undefined
      ? {
          body: JSON.stringify(body),
        }
      : {}),

    cache: "no-store",

    redirect: "error",

    signal: AbortSignal.timeout(15000),
  });
}

// ==========================================
// Origin Validation
// ==========================================

function validateOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");

  const configuredOrigin =
    process.env.APP_ORIGIN?.trim();

  if (!configuredOrigin) {
    return errorResponse(
      "APP_ORIGIN is not configured.",
      503
    );
  }

  let allowedOrigin: string;

  try {
    allowedOrigin =
      new URL(configuredOrigin).origin;
  } catch {
    return errorResponse(
      "Invalid application configuration.",
      503
    );
  }

  if (!origin || origin !== allowedOrigin) {
    return errorResponse(
      "Cross-origin request denied.",
      403
    );
  }

  return null;
}

// ==========================================
// Read JSON Request
// ==========================================

async function readJson(request: NextRequest) {
  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();

  if (contentType !== "application/json") {
    return {
      success: false as const,

      response: errorResponse(
        "Content-Type must be application/json.",
        415
      ),
    };
  }

  const maxBytes = 16 * 1024;

  if (!request.body) {
    return {
      success: false as const,

      response: errorResponse(
        "Request body is required.",
        400
      ),
    };
  }

  const reader = request.body.getReader();

  const decoder = new TextDecoder("utf-8", {
    fatal: true,
  });

  let size = 0;
  let text = "";

  try {
    while (true) {
      const { done, value } =
        await reader.read();

      if (done) break;

      size += value.byteLength;

      if (size > maxBytes) {
        await reader.cancel();

        return {
          success: false as const,

          response: errorResponse(
            "Request body is too large.",
            413
          ),
        };
      }

      text += decoder.decode(value, {
        stream: true,
      });
    }

    text += decoder.decode();

    const data: unknown = JSON.parse(text);

    if (!isObject(data)) {
      return {
        success: false as const,

        response: errorResponse(
          "Invalid request body.",
          400
        ),
      };
    }

    return {
      success: true as const,
      data,
    };
  } catch {
    return {
      success: false as const,

      response: errorResponse(
        "Invalid JSON request.",
        400
      ),
    };
  } finally {
    reader.releaseLock();
  }
}

// ==========================================
// Spring Boot Error Handling
// ==========================================

function backendError(status: number) {
  switch (status) {
    case 400:
      return errorResponse(
        "Share request is invalid.",
        400
      );

    case 401:
      return errorResponse(
        "Office authentication failed.",
        401
      );

    case 403:
      return errorResponse(
        "ဤ File ကို Share လုပ်ခွင့်မရှိပါ။",
        403
      );

    case 404:
      return errorResponse(
        "Workbook သို့မဟုတ် Share Link မတွေ့ပါ။",
        404
      );

    case 405:
      return errorResponse("Spring Boot Share API method is not implemented.", 405);

    case 409:
      return errorResponse(
        "Share Link conflict.",
        409
      );

    case 410:
      return errorResponse(
        "Share Link သက်တမ်းကုန်ဆုံးခြင်း သို့မဟုတ် ပိတ်ထားခြင်း ဖြစ်ပါသည်။",
        410
      );

    case 422:
      return errorResponse(
        "Share data validation failed.",
        422
      );

    case 429:
      return errorResponse(
        "Request များလွန်းနေပါသည်။",
        429
      );

    case 503:
      return errorResponse("Spring Boot Share Service is unavailable.", 503);

    default:
      return errorResponse(
        "Office share service is unavailable.",
        502
      );
  }
}

// Only expose known, safe backend error codes.
async function shareServiceError(response: Response) {
  const raw: unknown = await response.json().catch(() => null);
  const code = isObject(raw) ? (raw.code ?? raw.errorCode) : undefined;
  const messages: Record<string, string> = {
    TOKEN_NOT_RECOVERABLE: "ဤ Link ၏ မူလ Token ကို Database မှ ပြန်ယူ၍မရပါ။",
    TOKEN_HASH_MISMATCH: "ထည့်ထားသော URL သည် ရွေးထားသော Share Link နှင့် မကိုက်ညီပါ။",
    SHARE_REVOKED: "ဤ Share Link ကို အပြီးတိုင် ပိတ်ထားပါသည်။",
    ENCRYPTION_KEY_UNAVAILABLE: "Spring Boot တွင် SHEET_SHARE_ENCRYPTION_KEY_BASE64 (32-byte AES key) သတ်မှတ်ပြီး Server ပြန်စပါ။",
    TOKEN_DECRYPTION_FAILED: "Token ကို decrypt လုပ်၍မရပါ။ Backend key version ကို စစ်ဆေးပါ။",
    SHARE_NOT_FOUND: "Share Link မတွေ့ပါ။",
    ACCESS_DENIED: "ဤ Share Link ကို အသုံးပြုခွင့်မရှိပါ။",
  };
  if (typeof code === "string" && Object.prototype.hasOwnProperty.call(messages, code)) {
    const status = response.status >= 400 && response.status < 600 ? response.status : 502;
    return jsonResponse({ success: false, code, message: messages[code] }, status);
  }
  if (response.status === 503) return errorResponse("Spring Boot Share Service is unavailable.", 503);
  return backendError(response.status);
}

// ==========================================
// POST — Create Share Link
// ==========================================

export async function POST(
  request: NextRequest
) {
  try {
    const originError =
      validateOrigin(request);

    if (originError) return originError;

    const session =
      await authenticateOffice(request);

    if (!session.success) {
      return session.response;
    }

    const body = await readJson(request);

    if (!body.success) {
      return body.response;
    }

    const action = request.nextUrl.searchParams.get("action");
    if (action === "recover") {
      const shareId = request.nextUrl.searchParams.get("shareId");
      const token = body.data.token;
      if (!isUuid(shareId) || typeof token !== "string" || !TOKEN_PATTERN.test(token)) {
        return errorResponse("Invalid share ID or original token.", 400);
      }
      const response = await springRequest(
        `/api/sheet/shares/${encodeURIComponent(shareId)}/recover`,
        session.userId, "POST", { token }
      );
      if (!response.ok) return shareServiceError(response);
      // Confirm the exact same token is recoverable before reporting success.
      const check = await springRequest(
        `/api/sheet/shares/${encodeURIComponent(shareId)}/token`,
        session.userId, "GET"
      );
      if (!check.ok) return shareServiceError(check);
      const result: unknown = await check.json();
      if (!isObject(result) || !isUuid(result.id) ||
          result.id.toLowerCase() !== shareId.toLowerCase() || result.token !== token) {
        return errorResponse("Original token verification failed.", 502);
      }
      return jsonResponse({ success: true, id: result.id, recoverable: true });
    }
    if (action !== null) return errorResponse("Invalid share action.", 400);

    const {
      workbookId,
      permission,
      expiresInDays,
    } = body.data;

    // Validate Workbook ID

    if (!isUuid(workbookId)) {
      return errorResponse(
        "Invalid workbook ID.",
        400
      );
    }

    // Validate Permission

    if (!isPermission(permission)) {
      return errorResponse(
        "Permission must be VIEW or EDIT.",
        400
      );
    }

    // Default expiration: 7 days

    const expiration =
      expiresInDays === undefined
        ? 7
        : expiresInDays;

    if (!isExpiration(expiration)) {
      return errorResponse(
        "Invalid expiration period.",
        400
      );
    }

    // Create Share Link in Spring Boot

    const response = await springRequest(
      `/api/sheet/workbooks/${encodeURIComponent(workbookId)}/shares`,

      session.userId,

      "POST",

      {
        permission,

        expiresInDays: expiration,
      }
    );

    if (!response.ok) {
      return shareServiceError(response);
    }

    const result: unknown =
      await response.json();

    // Validate Backend Response

    if (
      !isObject(result) ||
      !isUuid(result.id) ||
      typeof result.token !== "string" ||
      !TOKEN_PATTERN.test(result.token)
    ) {
      return errorResponse(
        "Invalid share response from backend.",
        502
      );
    }

    return jsonResponse(
      {
        success: true,

        id: result.id,

        token: result.token,

        workbookId,

        permission,

        expiresAt:
          typeof result.expiresAt === "string"
            ? result.expiresAt
            : null,

        message:
          "Share Link ထုတ်ပြီးပါပြီ။",
      },
      201
    );
  } catch {
    return errorResponse(
      "Share Link ထုတ်၍မရပါ။ Service connection ကို စစ်ဆေးပါ။",
      503
    );
  }
}

// ==========================================
// GET — List Links / Recover Existing Token
// ==========================================

export async function GET(request: NextRequest) {
  try {
    const session = await authenticateOffice(request);
    if (!session.success) return session.response;

    const params = request.nextUrl.searchParams;
    const action = params.get("action");

    if (action === "token") {
      // Browser requests from other sites must not recover tokens.
      const site = request.headers.get("sec-fetch-site");
      if (site && site !== "same-origin" && site !== "none") {
        return errorResponse("Cross-origin request denied.", 403);
      }

      const shareId = params.get("shareId");
      if (!isUuid(shareId)) {
        return errorResponse("Invalid share ID.", 400);
      }

      const response = await springRequest(
        `/api/sheet/shares/${encodeURIComponent(shareId)}/token`,
        session.userId,
        "GET"
      );

      if (!response.ok) return shareServiceError(response);

      const result: unknown = await response.json();
      if (
        !isObject(result) ||
        !isUuid(result.id) ||
        result.id.toLowerCase() !== shareId.toLowerCase() ||
        typeof result.token !== "string" ||
        !TOKEN_PATTERN.test(result.token)
      ) {
        return errorResponse("Invalid share token response.", 502);
      }

      return jsonResponse({
        success: true,
        id: result.id,
        token: result.token,
      });
    }

    if (action !== null) {
      return errorResponse("Invalid share action.", 400);
    }

    const workbookId = params.get("workbookId");
    if (!isUuid(workbookId)) {
      return errorResponse("Invalid workbook ID.", 400);
    }

    const response = await springRequest(
      `/api/sheet/workbooks/${encodeURIComponent(workbookId)}/shares`,
      session.userId,
      "GET"
    );
    if (!response.ok) return shareServiceError(response);

    const result: unknown = await response.json();
    const items = Array.isArray(result)
      ? result
      : isObject(result) && Array.isArray(result.shares)
        ? result.shares
        : null;

    if (!items) {
      return errorResponse("Invalid share list response.", 502);
    }

    // Allowlist metadata only. Never return tokens, hashes or ciphertext.
    const shares: JsonObject[] = [];
    for (const item of items) {
      if (
        !isObject(item) ||
        !isUuid(item.id) ||
        !isPermission(item.permission) ||
        typeof item.enabled !== "boolean" ||
        (item.workbookId !== undefined &&
          (!isUuid(item.workbookId) ||
            item.workbookId.toLowerCase() !== workbookId.toLowerCase()))
      ) {
        return errorResponse("Invalid share metadata.", 502);
      }

      // Disabled links remain visible; permanently revoked links do not.
      if (item.revokedAt != null) continue;

      shares.push({
        id: item.id,
        workbookId,
        permission: item.permission,
        enabled: item.enabled,
        recoverable: item.recoverable === true,
        expiresAt: typeof item.expiresAt === "string" ? item.expiresAt : null,
        createdAt: typeof item.createdAt === "string" ? item.createdAt : null,
        lastAccessedAt: typeof item.lastAccessedAt === "string" ? item.lastAccessedAt : null,
      });
    }

    return jsonResponse({ success: true, workbookId, shares });
  } catch {
    return errorResponse("Share Links များ ရယူ၍မရပါ။", 503);
  }
}

// ==========================================
// PATCH — Update Share Permission
// ==========================================

export async function PATCH(
  request: NextRequest
) {
  try {
    const originError =
      validateOrigin(request);

    if (originError) return originError;

    const session =
      await authenticateOffice(request);

    if (!session.success) {
      return session.response;
    }

    const body = await readJson(request);

    if (!body.success) {
      return body.response;
    }

    const {
      id,
      permission,
      expiresInDays,
      enabled,
    } = body.data;

    if (!isUuid(id)) {
      return errorResponse(
        "Invalid share ID.",
        400
      );
    }

    const updates: JsonObject = {};

    // Update Permission

    if (permission !== undefined) {
      if (!isPermission(permission)) {
        return errorResponse(
          "Permission must be VIEW or EDIT.",
          400
        );
      }

      updates.permission = permission;
    }

    // Update Expiration

    if (expiresInDays !== undefined) {
      if (!isExpiration(expiresInDays)) {
        return errorResponse(
          "Invalid expiration period.",
          400
        );
      }

      updates.expiresInDays =
        expiresInDays;
    }

    // Enable / Disable

    if (enabled !== undefined) {
      if (typeof enabled !== "boolean") {
        return errorResponse(
          "Invalid enabled status.",
          400
        );
      }

      updates.enabled = enabled;
    }

    if (!Object.keys(updates).length) {
      return errorResponse(
        "No share settings to update.",
        400
      );
    }

    const response = await springRequest(
      `/api/sheet/shares/${encodeURIComponent(id)}`,

      session.userId,

      "PATCH",

      updates
    );

    if (!response.ok) {
      return shareServiceError(response);
    }

    return jsonResponse({
      success: true,

      id,

      message:
        "Share Settings ပြင်ဆင်ပြီးပါပြီ။",
    });
  } catch {
    return errorResponse(
      "Share Settings ပြင်ဆင်၍မရပါ။",
      503
    );
  }
}

// ==========================================
// DELETE — Permanently Revoke Share Link
// ==========================================

export async function DELETE(
  request: NextRequest
) {
  try {
    const originError =
      validateOrigin(request);

    if (originError) return originError;

    const session =
      await authenticateOffice(request);

    if (!session.success) {
      return session.response;
    }

    const shareId =
      request.nextUrl.searchParams.get("id");

    if (!isUuid(shareId)) {
      return errorResponse(
        "Invalid share ID.",
        400
      );
    }

    const response = await springRequest(
      `/api/sheet/shares/${encodeURIComponent(shareId)}`,

      session.userId,

      "DELETE"
    );

    if (!response.ok) {
      return shareServiceError(response);
    }

    return jsonResponse({
      success: true,

      id: shareId,

      message:
        "Share Link အပြီးတိုင် ပိတ်ပြီးပါပြီ။",
    });
  } catch {
    return errorResponse(
      "Share Link ပိတ်၍မရပါ။",
      503
    );
  }
}