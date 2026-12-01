export interface SavedWorkbook {
  id: string;
  name: string;
  revision: number;
  data: unknown;
  updatedAt: string;
}

interface SaveWorkbookInput {
  id?: string;
  name: string;
  data: unknown;
  revision?: number;
}

export async function saveCloudWorkbook(
  input: SaveWorkbookInput
): Promise<SavedWorkbook> {
  const response = await fetch(
    "/api/office/files/save",
    {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
      cache: "no-store",
    }
  );

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    const message = result?.message
      ?? `Save failed: HTTP ${response.status}`;

    const detail = result?.detail
      ? `\n${result.detail}`
      : "";

    throw new Error(`${message}${detail}`);
  }

  if (!result) {
    throw new Error("Invalid server response.");
  }

  return result;
}