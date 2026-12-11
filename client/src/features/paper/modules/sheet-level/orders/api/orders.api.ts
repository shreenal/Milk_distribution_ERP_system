import { http } from "@/shared/api/http";

import type {
  AddOrderProductPayload,
  AvailableOrderProduct,
  OrdersResponse,
  SaveMorningOrderEntry,
  SaveNightOrderEntry,
  SaveOrdersResponse,
  RepriceOrdersPayload,
  RepriceOrdersResponse,
} from "../types/orders.types";

// OD-12.7: expectedUpdatedAt is required on every mutation. Send the last
// itemsUpdatedAt, or an explicit null for a sheet that has never been saved.

export const ordersApi = {
  async getSheet(sheetId: number) {
    const response = await http.get<OrdersResponse>(
      `/api/orders/sheet/${sheetId}`,
    );

    return response.data;
  },

  async getSheetItems(sheetId: number) {
    const response = await http.get(`/api/orders/sheet/${sheetId}/items`);

    return response.data;
  },

  async getAvailableProducts(category: string) {
    const response = await http.get<AvailableOrderProduct[]>(
      `/api/orders/products?category=${encodeURIComponent(category)}`,
    );

    return response.data;
  },

  async saveNightEntries(
    sheetId: number,
    entries: SaveNightOrderEntry[],
    expectedUpdatedAt: string | null,
  ) {
    const response = await http.post<SaveOrdersResponse>(
      `/api/orders/sheet/${sheetId}/night-save`,
      { entries, expectedUpdatedAt },
    );

    return response.data;
  },

  async saveMorningEntries(
    sheetId: number,
    entries: SaveMorningOrderEntry[],
    expectedUpdatedAt: string | null,
  ) {
    const response = await http.post<SaveOrdersResponse>(
      `/api/orders/sheet/${sheetId}/morning-save`,
      { entries, expectedUpdatedAt },
    );

    return response.data;
  },

  // OD-11.2: returns the refreshed sheet (including the new itemsUpdatedAt).
  async addProduct(sheetId: number, payload: AddOrderProductPayload) {
    const response = await http.post<OrdersResponse>(
      `/api/orders/sheet/${sheetId}/products`,
      payload,
    );

    return response.data;
  },

  // OD-17: ADMIN only, REOPENED papers only. `dryRun` reports without writing.
  async repricePaper(paperId: number, payload: RepriceOrdersPayload) {
    const response = await http.post<RepriceOrdersResponse>(
      `/api/orders/paper/${paperId}/reprice`,
      payload,
    );

    return response.data;
  },

  // OD-11.3 / OD-12.7: a query string cannot carry a JSON null, so an
  // explicit null is the literal text "null".
  async removeProduct(
    sheetId: number,
    productId: number,
    expectedUpdatedAt: string | null,
  ) {
    const response = await http.delete<OrdersResponse>(
      `/api/orders/sheet/${sheetId}/products/${productId}`,
      { params: { expectedUpdatedAt: expectedUpdatedAt ?? "null" } },
    );

    return response.data;
  },
};
