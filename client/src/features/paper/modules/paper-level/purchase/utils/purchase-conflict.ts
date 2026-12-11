import { isAxiosError } from "axios";

import { getApiErrorStatus } from "@/shared/api/error";

// PD-77: what a failed write means for the screen.
//  RELOAD: HTTP 409 meaning the data changed (stale token, first-save race,
//          exhausted serialization retries). Discard the draft and reload.
//  KEEP:   HTTP 409 that changed nothing: the transaction timeout, or a
//          conflict that carries details[] (a dairy return conflict, DT-6.5).
//          Keep the edits and show the message.
//  NONE:   not a 409. Keep the edits and show the message and its details.
export type PurchaseConflictKind = "RELOAD" | "KEEP" | "NONE";

// Backend wording of the timeout 409 (transaction.constants.ts). The check
// breaks if that wording changes.
const TIMEOUT_TEXT = "took too long and nothing was saved";

export function classifyPurchaseConflict(error: unknown): PurchaseConflictKind {
  if (getApiErrorStatus(error) !== 409) return "NONE";

  const data = isAxiosError(error)
    ? (error.response?.data as
        { message?: unknown; details?: unknown } | undefined)
    : undefined;

  const message = typeof data?.message === "string" ? data.message : "";

  if (message.includes(TIMEOUT_TEXT)) return "KEEP";
  if (Array.isArray(data?.details) && data.details.length > 0) return "KEEP";

  return "RELOAD";
}
