import { http } from "@/shared/api/http";

import type {
  PurchaseResponse,
  RecalculatePurchaseRatesPayload,
  RecalculatePurchaseRatesResponse,
  SavePurchasePayload,
  SavePurchaseResponse,
  SignOffZeroAllocationPayload,
  SignOffZeroAllocationResponse,
} from "../types/purchase.types";

export const purchaseApi = {
  async getPaper(paperId: number) {
    const response = await http.get<PurchaseResponse>(
      `/api/purchases/${paperId}`,
    );

    return response.data;
  },

  // Partial upsert + explicit deletes (PD-5, PD-11). Also carries the ADMIN
  // operations purgeAll (PD-10) and reevaluateTrays (PD-34).
  async save(paperId: number, payload: SavePurchasePayload) {
    const response = await http.post<SavePurchaseResponse>(
      `/api/purchases/${paperId}`,
      payload,
    );

    return response.data;
  },

  // PD-23: ADMIN only, REOPENED papers only.
  async recalculateRates(
    paperId: number,
    payload: RecalculatePurchaseRatesPayload,
  ) {
    const response = await http.post<RecalculatePurchaseRatesResponse>(
      `/api/purchases/${paperId}/recalculate-rates`,
      payload,
    );

    return response.data;
  },

  // PD-38 / PD-66
  async signOffZeroAllocation(
    paperId: number,
    payload: SignOffZeroAllocationPayload,
  ) {
    const response = await http.post<SignOffZeroAllocationResponse>(
      `/api/purchases/${paperId}/sign-off-zero-allocation`,
      payload,
    );

    return response.data;
  },
};
