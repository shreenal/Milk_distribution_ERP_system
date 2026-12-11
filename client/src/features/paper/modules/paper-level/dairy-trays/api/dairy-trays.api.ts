import axios from "axios";

import { http } from "@/shared/api/http";
import { getApiErrorStatus } from "@/shared/api/error";

import type {
  DairyTrayResponse,
  RecalculateDairyTraysPayload,
  RecalculateDairyTraysResponse,
  SaveDairyTrayPayload,
  SaveDairyTrayResponse,
} from "../types/dairy-trays.types";

export const dairyTraysApi = {
  async getPaper(paperId: number) {
    const response = await http.get<DairyTrayResponse>(
      `/api/dairy-trays/${paperId}`,
    );

    return response.data;
  },

  async save(
    paperId: number,
    payload: SaveDairyTrayPayload,
    reconcileInactive = false,
  ) {
    const route = reconcileInactive ? "reconcile-inactive" : "save";
    const response = await http.post<SaveDairyTrayResponse>(
      `/api/dairy-trays/${paperId}/${route}`,
      payload,
    );

    return response.data;
  },

  async recalculateRange(payload: RecalculateDairyTraysPayload) {
    const response = await http.post<RecalculateDairyTraysResponse>(
      "/api/dairy-trays/recalculate",
      payload,
    );

    return response.data;
  },
};

function conflictMessage(error: unknown): string {
  if (!axios.isAxiosError(error)) {
    return "";
  }

  const raw = (error.response?.data as { message?: unknown } | undefined)
    ?.message;

  return typeof raw === "string" ? raw : "";
}

// DT-5.2: the transaction timed out and nothing was saved.
export function isTimeoutConflict(error: unknown): boolean {
  return (
    getApiErrorStatus(error) === 409 &&
    conflictMessage(error).includes("took too long")
  );
}

// DT-6.5: the change would leave returns above the balance. Nothing changed
// on the server, so the typed values are worth keeping.
export function isReturnDiscrepancyConflict(error: unknown): boolean {
  return (
    getApiErrorStatus(error) === 409 &&
    conflictMessage(error).includes("returned trays higher")
  );
}

// DT-14.5: after a failed save, a 409 that means "the data changed" (stale
// token, retries exhausted) discards the draft and reloads. These two do not.
export function keepsEditsOn409(error: unknown): boolean {
  return isTimeoutConflict(error) || isReturnDiscrepancyConflict(error);
}
