import { getApiErrorStatus } from "@/shared/api/error";

// CT-9.7: which 409s of a tray save mean "the sheet changed, reload it".
//  - stale token, unique-key race, serialization retries exhausted: the data
//    changed under the user -> discard edits and reload.
//  - "took too long, nothing was saved": nothing changed -> keep the edits.
//  - return discrepancy (the body carries `details[]`): the data is unchanged
//    and the user has to correct their own returns -> keep the edits.
const TIMEOUT_TEXT = "took too long and nothing was saved";

type ErrorBody = { message?: unknown; details?: unknown };

function errorBody(error: unknown): ErrorBody | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }

  const data = (error as { response?: { data?: unknown } }).response?.data;

  return typeof data === "object" && data !== null
    ? (data as ErrorBody)
    : undefined;
}

export function isReloadConflict(error: unknown): boolean {
  if (getApiErrorStatus(error) !== 409) {
    return false;
  }

  const body = errorBody(error);

  if (Array.isArray(body?.details)) {
    return false;
  }

  const message = Array.isArray(body?.message)
    ? body.message.join(" ")
    : String(body?.message ?? "");

  return !message.includes(TIMEOUT_TEXT);
}
