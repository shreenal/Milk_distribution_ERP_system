import { http } from "@/shared/api/http";

import type {
  CashSettlementView,
  SaveBankDepositsPayload,
  SaveCashSettlementResponse,
  SaveDirectCollectionsPayload,
  SaveRouteDenominationsPayload,
  SaveRouteExpensesPayload,
} from "../types/cash-settlement.types";

export const cashSettlementApi = {
  async getPaper(paperId: number) {
    const response = await http.get<CashSettlementView>(
      `/api/cash-settlement/${paperId}`,
    );

    return response.data;
  },

  async saveRouteExpenses(paperId: number, payload: SaveRouteExpensesPayload) {
    const response = await http.post<SaveCashSettlementResponse>(
      `/api/cash-settlement/${paperId}/route-expenses`,
      payload,
    );

    return response.data;
  },

  async saveRouteDenominations(
    paperId: number,
    payload: SaveRouteDenominationsPayload,
  ) {
    const response = await http.post<SaveCashSettlementResponse>(
      `/api/cash-settlement/${paperId}/route-denominations`,
      payload,
    );

    return response.data;
  },

  async saveDirectCollections(
    paperId: number,
    payload: SaveDirectCollectionsPayload,
  ) {
    const response = await http.post<SaveCashSettlementResponse>(
      `/api/cash-settlement/${paperId}/direct-collections`,
      payload,
    );

    return response.data;
  },

  async saveBankDeposits(paperId: number, payload: SaveBankDepositsPayload) {
    const response = await http.post<SaveCashSettlementResponse>(
      `/api/cash-settlement/${paperId}/bank-deposits`,
      payload,
    );

    return response.data;
  },
};
