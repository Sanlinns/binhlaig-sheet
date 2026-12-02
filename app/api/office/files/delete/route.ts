import { NextRequest, NextResponse } from "next/server";

import { getAuth, isOfficeAdmin } from "@/lib/auth";

import {
  deleteOfficeFile,
  isWorkbookId,
  OfficeApiError,
  officeDeleteMessage,
} from "@/lib/office-server";

// ==========================================
// JSON Response
// ==========================================

function jsonResponse(
  data: unknown,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, private, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

// ==========================================
// Error Response
// ==========================================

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
// Origin Validation
// ==========================================

function validateOrigin(request: NextRequest) {
  const appOrigin =
    process.env.APP_ORIGIN?.trim();

  if (!appOrigin) {
    return errorResponse(
      "APP_ORIGIN is not configured.",
      503
    );
  }

  let allowedOrigin: string;

  try {
    allowedOrigin = new URL(appOrigin).origin;
  } catch {
    return errorResponse(
      "Invalid APP_ORIGIN configuration.",
      503
    );
  }

  const origin = request.headers.get("origin");

  if (!origin || origin !== allowedOrigin) {
    return errorResponse(
      "Cross-origin request denied.",
      403
    );
  }

  return null;
}

// ==========================================
// DELETE — Office Workbook
// ==========================================

export async function DELETE(
  request: NextRequest
) {
  try {
    // ======================================
    // 1. Validate Request Origin
    // ======================================

    const originError = validateOrigin(request);

    if (originError) {
      return originError;
    }

    // ======================================
    // 2. Validate Office Session
    // ======================================

    const session = await (await getAuth()).api.getSession({
      headers: request.headers,

      query: {
        disableCookieCache: true,
      },
    });

    if (!session?.user?.id) {
      return errorResponse(
        "Session သက်တမ်းကုန်ဆုံးသွားပါပြီ။ ပြန်လည် Login ဝင်ပါ။",
        401
      );
    }

    // ======================================
    // 3. Validate Office Admin Permission
    // ======================================

    if (!isOfficeAdmin(session.user.email)) {
      return errorResponse(
        "Business Edition အသုံးပြုခွင့်မရှိပါ။",
        403
      );
    }

    // ======================================
    // 4. Validate Content Type
    // ======================================

    const contentType = request.headers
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

    // ======================================
    // 5. Read Request Body
    // ======================================

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return errorResponse(
        "Invalid JSON request.",
        400
      );
    }

    if (
      body === null ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return errorResponse(
        "Invalid request body.",
        400
      );
    }

    // ======================================
    // 6. Validate Workbook ID
    // ======================================

    const id = (body as Record<string, unknown>).id;

    if (!isWorkbookId(id)) {
      return errorResponse(
        "ဖျက်လိုသော စာရင်းဖိုင် ID မမှန်ကန်ပါ။",
        400
      );
    }

    // ======================================
    // 7. Delete Workbook From Spring Boot
    // ======================================

    await deleteOfficeFile(
      session.user.id,
      id
    );

    // ======================================
    // 8. Success Response
    // ======================================

    return jsonResponse({
      success: true,

      id,

      message:
        "စာရင်းဖိုင်ကို အောင်မြင်စွာ ဖျက်ပြီးပါပြီ။",
    });

  } catch (error) {

    // ======================================
    // 9. Backend Error Handling
    // ======================================

    const status =
      error instanceof OfficeApiError &&
      error.status >= 400 &&
      error.status < 500
        ? error.status
        : 502;

    return errorResponse(
      officeDeleteMessage(error),
      status
    );
  }
}