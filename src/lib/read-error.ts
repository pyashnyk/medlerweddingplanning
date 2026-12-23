import "server-only";

/** Plain-language reason a sheet read failed. The full error goes to the server log only. */
export function explainReadError(error: unknown): string {
  const status = (error as { status?: number; response?: { status?: number } })?.response?.status;
  console.error("Sheet read failed", status ?? "", error instanceof Error ? error.message : "");
  if (status === 403) return "Google refused access. Share the sheet with the service account's email as an Editor.";
  if (status === 404) return "The sheet wasn't found. Check GOOGLE_SHEET_ID.";
  if (status === 429) return "Google is asking us to slow down. Wait a minute, then reload.";
  return "Google Sheets couldn't be reached. Wait a moment, then reload.";
}
