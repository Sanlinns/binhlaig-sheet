import { handleWorkbookRequest } from "@/lib/workbook-proxy";
export const GET = (request: Request) => handleWorkbookRequest(request);
export const POST = GET;
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
