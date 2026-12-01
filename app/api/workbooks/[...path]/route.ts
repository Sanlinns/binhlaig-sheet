import { handleWorkbookRequest } from "@/lib/workbook-proxy";
async function handle(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  return handleWorkbookRequest(request, "/" + path.join("/"));
}
export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
