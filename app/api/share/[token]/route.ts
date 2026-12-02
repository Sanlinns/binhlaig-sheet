import { NextRequest, NextResponse } from "next/server";

// ==========================================
// Types
// ==========================================

type RouteContext = {
  params: Promise<{
    token: string;
  }>;
};

type JsonObject = Record<string, unknown>;

const MAX_BODY_BYTES = 5 * 1024 * 1024;

const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

// ==========================================
// Security Headers
// ==========================================

const securityHeaders = {
  "Cache-Control": "no-store, private, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

// ==========================================
// JSON Response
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
// Validate Object
// ==========================================

function isObject(
  value: unknown
): value is JsonObject {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

// ==========================================
// Spring Boot API URL
// ==========================================

function getApiUrl(token: string) {
  const baseUrl =
    process.env.SPRING_API_URL?.trim();

  if (!baseUrl) {
    throw new Error(
      "Spring Boot API is not configured."
    );
  }

  return (
    baseUrl.replace(/\/+$/, "") +
    `/api/sheet/public/${encodeURIComponent(token)}`
  );
}

// ==========================================
// Token Validation
// ==========================================

function isValidToken(token: string) {
  return SHARE_TOKEN_PATTERN.test(token);
}

// ==========================================
// Normalize Workbook Data
// ==========================================

function normalizeWorkbook(
  value: unknown
) {
  if (!isObject(value)) {
    throw new Error("Invalid workbook data.");
  }

  if (
    value.type !== "binhlaig-sheet" ||
    value.version !== 1 ||
    !Array.isArray(value.sheets) ||
    value.sheets.length === 0
  ) {
    throw new Error("Invalid workbook format.");
  }

  const formattingFields = [
    "rotations",
    "alignments",
    "fills",
    "fonts",
    "currencies",
    "widths",
    "heights",
  ] as const;

  const sheets = value.sheets.map(
    (sheet: unknown) => {

      if (
        !isObject(sheet) ||
        typeof sheet.name !== "string" ||
        !sheet.name.trim() ||
        !isObject(sheet.cells)
      ) {
        throw new Error("Invalid sheet data.");
      }

      // Validate cell addresses and values

      for (
        const [address, cellValue]
        of Object.entries(sheet.cells)
      ) {
        if (
          !/^[A-Z](?:[1-9]\d?|100)$/.test(address) ||
          typeof cellValue !== "string"
        ) {
          throw new Error(
            "Invalid cell data."
          );
        }
      }

      // Ensure formatting fields are objects

      const formatting: JsonObject = {};

      for (const field of formattingFields) {
        const fieldValue = sheet[field];

        if (fieldValue === undefined) {
          formatting[field] = {};
          continue;
        }

        if (!isObject(fieldValue)) {
          throw new Error(
            `Invalid ${field} format.`
          );
        }

        formatting[field] = fieldValue;
      }

      return {
        name: sheet.name.trim(),
        cells: sheet.cells,

        ...formatting,
      };
    }
  );

  return {
    type: "binhlaig-sheet",
    version: 1,
    sheets,
  };
}

// ==========================================
// Spring Boot Error Handling
// ==========================================

function backendError(status: number) {
  switch (status) {

    case 400:
      return errorResponse(
        "Workbook data is invalid.",
        400
      );

    case 401:
    case 403:
      return errorResponse(
        "ဤစာရင်းကို အသုံးပြုရန် သို့မဟုတ် ပြင်ဆင်ရန် ခွင့်ပြုချက်မရှိပါ။",
        status
      );

    case 404:
      return errorResponse(
        "Shared spreadsheet was not found.",
        404
      );

    case 409:
      return errorResponse(
        "အခြားသူတစ်ဦးက စာရင်းကို ပြင်ဆင်ထားပါသည်။ သင်ပြင်ဆင်ထားသော Data ကို မပျောက်စေဘဲ စာရင်းအသစ်နှင့် ပြန်လည်ညှိနှိုင်းပါ။",
        409
      );

    case 410:
      return errorResponse(
        "Share Link သက်တမ်းကုန်ဆုံးသွားပါပြီ သို့မဟုတ် ပိတ်ထားပါသည်။",
        410
      );

    case 413:
      return errorResponse(
        "Workbook file is too large.",
        413
      );

    case 422:
      return errorResponse(
        "Workbook data validation failed.",
        422
      );

    case 429:
      return errorResponse(
        "Too many requests. Please try again later.",
        429
      );

    default:
      return errorResponse(
        "Workbook service is unavailable.",
        502
      );
  }
}

// ==========================================
// Limited JSON Body Reader
// ==========================================

async function readRequestBody(
  request: NextRequest
): Promise<unknown> {

  if (!request.body) {
    throw new Error("EMPTY_BODY");
  }

  const reader = request.body.getReader();

  const decoder = new TextDecoder(
    "utf-8",
    { fatal: true }
  );

  let totalBytes = 0;
  let text = "";

  try {
    while (true) {

      const { done, value } =
        await reader.read();

      if (done) break;

      totalBytes += value.byteLength;

      if (totalBytes > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new Error("BODY_TOO_LARGE");
      }

      text += decoder.decode(value, {
        stream: true,
      });
    }

    text += decoder.decode();

    return JSON.parse(text);

  } finally {
    reader.releaseLock();
  }
}

// ==========================================
// GET — Open Shared Spreadsheet
// ==========================================

export async function GET(
  _request: NextRequest,
  { params }: RouteContext
) {

  const { token } = await params;

  if (!isValidToken(token)) {
    return errorResponse(
      "Invalid share link.",
      404
    );
  }

  try {

    const response = await fetch(
      getApiUrl(token),
      {
        method: "GET",

        headers: {
          Accept: "application/json",
        },

        cache: "no-store",

        redirect: "error",

        signal: AbortSignal.timeout(15000),
      }
    );

    if (!response.ok) {
      return backendError(response.status);
    }

    const result: unknown =
      await response.json();

    if (
      !isObject(result) ||
      typeof result.id !== "string" ||
      !result.id ||
      typeof result.name !== "string" ||
      typeof result.revision !== "number" ||
      !Number.isSafeInteger(result.revision) ||
      result.revision < 0 ||
      (
        result.permission !== "VIEW" &&
        result.permission !== "EDIT"
      )
    ) {
      return errorResponse(
        "Invalid workbook response.",
        502
      );
    }

    let workbook;

    try {
      workbook = normalizeWorkbook(
        result.data
      );
    } catch {
      return errorResponse(
        "Invalid workbook data.",
        502
      );
    }

    return jsonResponse({

      id: result.id,

      name: result.name,

      revision: result.revision,

      permission: result.permission,

      data: workbook,

    });

  } catch {

    return errorResponse(
      "Spring Boot API သို့ ချိတ်ဆက်၍မရပါ။",
      503
    );

  }
}

// ==========================================
// PUT — Save Shared Spreadsheet
// ==========================================

export async function PUT(
  request: NextRequest,
  { params }: RouteContext
) {

  const { token } = await params;

  // Validate share token

  if (!isValidToken(token)) {
    return errorResponse(
      "Invalid share link.",
      404
    );
  }

  // Prevent cross-origin browser requests

  const origin =
    request.headers.get("origin");

  const configuredOrigin =
    process.env.APP_ORIGIN?.trim();

  let allowedOrigin: string;

  try {
    allowedOrigin = configuredOrigin
      ? new URL(configuredOrigin).origin
      : request.nextUrl.origin;
  } catch {
    return errorResponse(
      "Invalid server configuration.",
      503
    );
  }

  if (origin && origin !== allowedOrigin) {
    return errorResponse(
      "Cross-origin request denied.",
      403
    );
  }

  // Validate Content Type

  const contentType =
    request.headers
      .get("content-type")
      ?.split(";")[0]
      .trim()
      .toLowerCase();

  if (contentType !== "application/json") {
    return errorResponse(
      "Content-Type must be application/json.",
      415
    );
  }

  // Validate request size

  const contentLength =
    request.headers.get("content-length");

  if (
    contentLength &&
    Number(contentLength) > MAX_BODY_BYTES
  ) {
    return errorResponse(
      "Workbook file is too large.",
      413
    );
  }

  // Read request body

  let body: unknown;

  try {

    body = await readRequestBody(request);

  } catch (error) {

    if (
      error instanceof Error &&
      error.message === "BODY_TOO_LARGE"
    ) {
      return errorResponse(
        "Workbook file is too large.",
        413
      );
    }

    return errorResponse(
      "Invalid JSON request.",
      400
    );
  }

  if (!isObject(body)) {
    return errorResponse(
      "Invalid request body.",
      400
    );
  }

  // Validate Revision

  const revision = body.revision;

  if (
    typeof revision !== "number" ||
    !Number.isSafeInteger(revision) ||
    revision < 0
  ) {
    return errorResponse(
      "Invalid workbook revision.",
      400
    );
  }

  // Normalize Workbook Data

  let workbook;

  try {

    workbook = normalizeWorkbook(
      body.data
    );

  } catch (error) {

    return errorResponse(
      error instanceof Error
        ? error.message
        : "Invalid workbook data.",
      400
    );
  }

  const payload = JSON.stringify({
    revision,
    data: workbook,
  });

  if (
    new TextEncoder().encode(payload)
      .byteLength > MAX_BODY_BYTES
  ) {
    return errorResponse(
      "Workbook file is too large.",
      413
    );
  }

  // ========================================
  // Send update to Spring Boot
  // ========================================

  try {

    const response = await fetch(
      getApiUrl(token),
      {
        method: "PUT",

        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },

        body: payload,

        cache: "no-store",

        redirect: "error",

        signal: AbortSignal.timeout(15000),
      }
    );

    // Backend validates:
    // Token
    // EDIT permission
    // Link expiration
    // Enabled status
    // Workbook revision
    // Workbook data

    if (!response.ok) {
      return backendError(response.status);
    }

    const result: unknown =
      await response.json();

    // Validate save response

    if (
      !isObject(result) ||
      typeof result.id !== "string" ||
      !result.id ||
      typeof result.name !== "string" ||
      typeof result.revision !== "number" ||
      !Number.isSafeInteger(result.revision) ||
      result.revision <= revision
    ) {
      return errorResponse(
        "Invalid save response from server.",
        502
      );
    }

    return jsonResponse({

      success: true,

      id: result.id,

      name: result.name,

      revision: result.revision,

      message: "စာရင်း သိမ်းဆည်းပြီးပါပြီ။",

    });

  } catch {

    return errorResponse(
      "Database တွင် စာရင်းသိမ်းဆည်းမှု အတည်မပြုနိုင်ပါ။",
      503
    );

  }
}