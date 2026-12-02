import { NextRequest, NextResponse } from "next/server";
import { createHmac, randomUUID } from "node:crypto";
import { getAuth, isOfficeAdmin } from "@/lib/auth";

const isDevelopment =
  process.env.NODE_ENV === "development";

const formattingFields = [
  "rotations",
  "alignments",
  "fills",
  "fonts",
  "currencies",
  "widths",
  "heights",
] as const;

// ==========================================
// JSON Object Validation
// ==========================================

function isObject(
  value: unknown
): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function objectOrEmpty(
  value: unknown
): Record<string, unknown> {
  if (value === undefined || value === null) {
    return {};
  }

  if (!isObject(value)) {
    throw new Error("Invalid sheet formatting object.");
  }

  return value;
}

// ==========================================
// Office JWT Token
// ==========================================

function createOfficeToken(userId: string) {
  const secret =
    process.env.OFFICE_JWT_SECRET_BASE64?.trim();

  const issuer =
    process.env.OFFICE_JWT_ISSUER?.trim();

  const audience =
    process.env.OFFICE_JWT_AUDIENCE?.trim();

  if (!secret || !issuer || !audience) {
    throw new Error(
      "Office JWT configuration is missing."
    );
  }

  const key = Buffer.from(secret, "base64");

  if (key.length < 32) {
    throw new Error("Invalid Office JWT secret.");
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

  const signature = createHmac("sha256", key)
    .update(`${header}.${payload}`)
    .digest("base64url");

  return `${header}.${payload}.${signature}`;
}

// ==========================================
// Error Response
// ==========================================

function errorResponse(
  message: string,
  status: number,
  source: string,
  requestId: string,
  detail?: string
) {
  if (isDevelopment) {
    console.error("[Office Save Error]", {
      requestId,
      source,
      status,
      message,
      detail: detail ?? "No additional details",
    });
  }

  return NextResponse.json(
    {
      success: false,
      message,
      status,
      source,
      requestId,

      ...(isDevelopment && detail
        ? { detail }
        : {}),
    },
    { status }
  );
}

// ==========================================
// POST - Create / Update Workbook
// ==========================================

export async function POST(request: NextRequest) {
  const requestId = randomUUID();

  try {
    // ======================================
    // 1. Request Origin
    // ======================================

    const origin = request.headers.get("origin");

    const trustedOrigin =
      process.env.BETTER_AUTH_URL ||
      "http://localhost:3000";

    if (
      !origin ||
      origin !== new URL(trustedOrigin).origin
    ) {
      return errorResponse(
        "Invalid request origin.",
        403,
        "NEXTJS_ORIGIN",
        requestId
      );
    }

    // ======================================
    // 2. Better Auth Session
    // ======================================

    const session = await (await getAuth()).api.getSession({
      headers: request.headers,

      query: {
        disableCookieCache: true,
      },
    });

    if (!session?.user?.id) {
      return errorResponse(
        "Session expired. Please sign in again.",
        401,
        "BETTER_AUTH_SESSION",
        requestId
      );
    }

    // ======================================
    // 3. Office Permission
    // ======================================

    if (!isOfficeAdmin(session.user.email)) {
      return errorResponse(
        "Office access denied.",
        403,
        "OFFICE_PERMISSION",
        requestId
      );
    }

    // ======================================
    // 4. Request JSON
    // ======================================

    const body = await request
      .json()
      .catch(() => null);

    if (!isObject(body)) {
      return errorResponse(
        "Invalid JSON request.",
        400,
        "NEXTJS_REQUEST",
        requestId
      );
    }

    // ======================================
    // 5. File Name
    // ======================================

    const name =
      typeof body.name === "string"
        ? body.name
            .trim()
            .replace(/\.binhlaigsheet$/i, "")
            .trim()
        : "";

    if (!name || name.length > 255) {
      return errorResponse(
        "Invalid file name.",
        400,
        "NEXTJS_FILE_NAME",
        requestId,
        "File name must contain between 1 and 255 characters."
      );
    }

    // ======================================
    // 6. Workbook Validation
    // ======================================

    const data = body.data;

    if (!isObject(data)) {
      return errorResponse(
        "Workbook data is missing.",
        400,
        "NEXTJS_WORKBOOK_DATA",
        requestId
      );
    }

    if (data.type !== "binhlaig-sheet") {
      return errorResponse(
        "Invalid workbook type.",
        400,
        "NEXTJS_WORKBOOK_TYPE",
        requestId,
        "Expected data.type: binhlaig-sheet"
      );
    }

    if (data.version !== 1) {
      return errorResponse(
        "Invalid workbook version.",
        400,
        "NEXTJS_WORKBOOK_VERSION",
        requestId,
        "Expected data.version: 1"
      );
    }

    if (
      !Array.isArray(data.sheets) ||
      data.sheets.length === 0
    ) {
      return errorResponse(
        "Workbook sheets are missing.",
        400,
        "NEXTJS_WORKBOOK_SHEETS",
        requestId
      );
    }

    // ======================================
    // 7. Normalize Sheet Data
    // ======================================

    const normalizedSheets: Record<
      string,
      unknown
    >[] = [];

    for (
      let index = 0;
      index < data.sheets.length;
      index++
    ) {
      const sheet: unknown = data.sheets[index];

      if (!isObject(sheet)) {
        return errorResponse(
          "Invalid sheet structure.",
          400,
          "NEXTJS_SHEET_STRUCTURE",
          requestId,
          `Sheet ${index + 1} must be an object.`
        );
      }

      if (
        typeof sheet.name !== "string" ||
        !sheet.name.trim()
      ) {
        return errorResponse(
          "Invalid sheet name.",
          400,
          "NEXTJS_SHEET_NAME",
          requestId,
          `Sheet ${index + 1} must have a name.`
        );
      }

      if (!isObject(sheet.cells)) {
        return errorResponse(
          "Invalid sheet cells.",
          400,
          "NEXTJS_SHEET_CELLS",
          requestId,
          `Sheet ${index + 1}: cells must be an object.`
        );
      }

      // Formatting fields များ Object ဟုတ်မဟုတ်စစ်ရန်

      for (const field of formattingFields) {
        const value = sheet[field];

        if (
          value !== undefined &&
          value !== null &&
          !isObject(value)
        ) {
          return errorResponse(
            "Invalid sheet formatting.",
            400,
            "NEXTJS_SHEET_FORMATTING",
            requestId,
            `Sheet ${index + 1}: ${field} must be an object.`
          );
        }
      }

      // မပါဝင်သော Formatting fields များကို
      // Empty Object {} ဖြည့်ပေးရန်

      const normalizedSheet = {
        ...sheet,

        name: sheet.name,

        cells: sheet.cells,

        rotations: objectOrEmpty(
          sheet.rotations
        ),

        alignments: objectOrEmpty(
          sheet.alignments
        ),

        fills: objectOrEmpty(
          sheet.fills
        ),

        fonts: objectOrEmpty(
          sheet.fonts
        ),

        currencies: objectOrEmpty(
          sheet.currencies
        ),

        widths: objectOrEmpty(
          sheet.widths
        ),

        heights: objectOrEmpty(
          sheet.heights
        ),
      };

      normalizedSheets.push(normalizedSheet);
    }

    // Complete Workbook Data

    const normalizedData = {
      ...data,

      type: "binhlaig-sheet",

      version: 1,

      sheets: normalizedSheets,
    };

    // ======================================
    // 8. Spring Boot API Configuration
    // ======================================

    const apiUrl =
      process.env.SPRING_API_URL?.trim();

    if (!apiUrl) {
      return errorResponse(
        "Spring Boot API is not configured.",
        503,
        "SPRING_CONFIGURATION",
        requestId
      );
    }

    // ======================================
    // 9. Create or Update Workbook
    // ======================================

    const isUpdate =
      body.id !== undefined &&
      body.id !== null &&
      body.id !== "";

    if (isUpdate) {
      const validId =
        typeof body.id === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          body.id
        );

      if (!validId) {
        return errorResponse(
          "Invalid workbook ID.",
          400,
          "NEXTJS_WORKBOOK_ID",
          requestId
        );
      }

      if (
        typeof body.revision !== "number" ||
        !Number.isSafeInteger(body.revision) ||
        body.revision < 0
      ) {
        return errorResponse(
          "Invalid workbook revision.",
          400,
          "NEXTJS_WORKBOOK_REVISION",
          requestId
        );
      }
    }

    // ======================================
    // 10. Generate Office JWT
    // ======================================

    let token: string;

    try {
      token = createOfficeToken(
        session.user.id
      );
    } catch {
      return errorResponse(
        "Office JWT configuration is invalid.",
        503,
        "OFFICE_JWT_CONFIGURATION",
        requestId
      );
    }

    // ======================================
    // 11. Backend API Endpoint
    // ======================================

    const endpoint =
      `${apiUrl.replace(/\/+$/, "")}/api/sheet/workbooks` +
      (isUpdate
        ? `/${body.id}`
        : "");

    const method = isUpdate
      ? "PUT"
      : "POST";

    // ======================================
    // 12. Normalized Payload
    // ======================================

    const payload = {
      name,

      data: normalizedData,

      ...(isUpdate
        ? {
            revision: body.revision,
          }
        : {}),
    };

    const serializedPayload =
      JSON.stringify(payload);

    // ======================================
    // 13. Development Diagnostics
    // ======================================

    if (isDevelopment) {
      console.info("[Office Save Request]", {
        requestId,

        method,

        endpoint,

        isUpdate,

        sheetCount: normalizedSheets.length,

        workbookType: normalizedData.type,

        workbookVersion: normalizedData.version,

        payloadBytes: Buffer.byteLength(
          serializedPayload,
          "utf8"
        ),

        formattingNormalized: true,
      });

      console.info("[Office Sheet Validation]", {
        requestId,

        sheets: normalizedSheets.map(
          (sheet, index) => ({
            index,

            cells: isObject(sheet.cells),

            rotations: isObject(
              sheet.rotations
            ),

            alignments: isObject(
              sheet.alignments
            ),

            fills: isObject(
              sheet.fills
            ),

            fonts: isObject(
              sheet.fonts
            ),

            currencies: isObject(
              sheet.currencies
            ),

            widths: isObject(
              sheet.widths
            ),

            heights: isObject(
              sheet.heights
            ),
          })
        ),
      });
    }

    // ======================================
    // 14. Send Request to Spring Boot
    // ======================================

    let response: Response;

    try {
      response = await fetch(endpoint, {
        method,

        headers: {
          Authorization: `Bearer ${token}`,

          "Content-Type": "application/json",

          Accept: "application/json",

          "X-Request-ID": requestId,
        },

        body: serializedPayload,

        cache: "no-store",

        redirect: "error",

        signal: AbortSignal.timeout(15000),
      });
    } catch (error) {
      const timedOut =
        error instanceof Error &&
        (
          error.name === "TimeoutError" ||
          error.name === "AbortError"
        );

      return errorResponse(
        timedOut
          ? "Spring Boot request timed out."
          : "Cannot connect to Spring Boot.",

        timedOut ? 504 : 502,

        "SPRING_CONNECTION",

        requestId
      );
    }

    // ======================================
    // 15. Read Backend Response
    // ======================================

    const responseText =
      await response.text();

    let result: unknown = null;

    try {
      result = JSON.parse(responseText);
    } catch {
      // Response is not JSON.
    }

    // ======================================
    // 16. Handle Backend Errors
    // ======================================

    if (!response.ok) {
      let backendMessage =
        `HTTP ${response.status}`;

      if (isObject(result)) {
        if (typeof result.message === "string") {
          backendMessage = result.message;
        } else if (
          typeof result.detail === "string"
        ) {
          backendMessage = result.detail;
        } else if (
          typeof result.error === "string"
        ) {
          backendMessage = result.error;
        }
      }

      let message =
        `Spring Boot save failed: HTTP ${response.status}`;

      switch (response.status) {
        case 400:
          message =
            "Spring Boot rejected workbook data.";
          break;

        case 401:
          message =
            "Spring Boot rejected the Office JWT.";
          break;

        case 403:
          message =
            "You do not have permission to save this file.";
          break;

        case 404:
          message =
            "Workbook or API endpoint was not found.";
          break;

        case 409:
          message =
            "File has been modified on another device.";
          break;

        case 413:
          message =
            "Workbook file is too large.";
          break;

        case 422:
          message =
            "Workbook validation failed.";
          break;

        case 500:
          message =
            "Spring Boot database save failed.";
          break;
      }

      return errorResponse(
        message,

        response.status,

        "SPRING_BOOT",

        requestId,

        backendMessage.slice(0, 1000)
      );
    }

    // ======================================
    // 17. Validate Successful Response
    // ======================================

    if (
      !isObject(result) ||
      typeof result.id !== "string" ||
      typeof result.revision !== "number" ||
      !Number.isSafeInteger(result.revision) ||
      result.revision < 0
    ) {
      return errorResponse(
        "Invalid workbook response from Spring Boot.",
        502,
        "SPRING_RESPONSE",
        requestId,
        "Expected workbook ID and revision in the response."
      );
    }

    // ======================================
    // 18. Save Success
    // ======================================

    if (isDevelopment) {
      console.info("[Office Save Success]", {
        requestId,

        status: response.status,

        workbookId: result.id,

        revision: result.revision,

        sheetCount: normalizedSheets.length,
      });
    }

    return NextResponse.json(
      {
        ...result,

        name:
          typeof result.name === "string"
            ? result.name
            : name,
      },

      {
        status: response.status,
      }
    );
  } catch (error) {
    if (isDevelopment) {
      console.error("[Office Save Exception]", {
        requestId,

        errorType:
          error instanceof Error
            ? error.name
            : "UnknownError",
      });
    }

    return errorResponse(
      "Unable to save file to the database.",

      500,

      "NEXTJS_SERVER",

      requestId
    );
  }
}