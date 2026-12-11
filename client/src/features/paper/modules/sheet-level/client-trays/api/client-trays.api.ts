import { http } from "@/shared/api/http";

import type {
  ClientTraysResponse,
  SaveTrayReturnEntry,
  SaveClientTraysResponse,
  RecalculateClientTraysResponse,
} from "../types/client-trays.types";

export const clientTraysApi = {
  async getSheet(sheetId: number) {
    const response = await http.get<ClientTraysResponse>(
      `/api/client-trays/sheet/${sheetId}`,
    );

    return response.data;
  },

  // `expectedUpdatedAt` is mandatory: the sheet's client_trays_updated_at as
  // loaded, or an explicit null when that token is still empty.
  async saveTrayEntries(
    sheetId: number,
    entries: SaveTrayReturnEntry[],
    expectedUpdatedAt: string | null,
    // ADMIN only (CT-15.5): same body, but only inactive tray types change.
    reconcileInactive = false,
  ) {
    const route = reconcileInactive ? "reconcile-inactive" : "save";

    const response = await http.post<SaveClientTraysResponse>(
      `/api/client-trays/sheet/${sheetId}/${route}`,
      { entries, expectedUpdatedAt },
    );

    return response.data;
  },

  // ADMIN only (decision 26): queues a background recalculation of every
  // paper whose sale date is in the range (inclusive, at most 31 days).
  async recalculateRange(fromDate: string, toDate: string) {
    const response = await http.post<RecalculateClientTraysResponse>(
      "/api/client-trays/recalculate",
      { fromDate, toDate },
    );

    return response.data;
  },
};
