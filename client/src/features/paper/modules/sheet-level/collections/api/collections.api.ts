import { http } from "@/shared/api/http";

import type {
  CollectionsResponse,
  SaveAdminCollectionsPayload,
  SaveCollectionsResponse,
  SaveMorningCollectionsPayload,
  SaveNightCollectionsPayload,
} from "../types/collections.types";

async function save<TPayload>(url: string, payload: TPayload) {
  const response = await http.post<SaveCollectionsResponse>(url, payload);

  return response.data;
}

export const collectionsApi = {
  async getSheet(sheetId: number) {
    const response = await http.get<CollectionsResponse>(
      `/api/collections/sheet/${sheetId}`,
    );

    return response.data;
  },

  saveMilkNight(sheetId: number, payload: SaveNightCollectionsPayload) {
    return save(`/api/collections/sheet/${sheetId}/milk/night-save`, payload);
  },

  saveNonMilkNight(sheetId: number, payload: SaveNightCollectionsPayload) {
    return save(
      `/api/collections/sheet/${sheetId}/non-milk/night-save`,
      payload,
    );
  },

  saveMilkMorning(sheetId: number, payload: SaveMorningCollectionsPayload) {
    return save(`/api/collections/sheet/${sheetId}/milk/morning-save`, payload);
  },

  saveNonMilkMorning(sheetId: number, payload: SaveMorningCollectionsPayload) {
    return save(
      `/api/collections/sheet/${sheetId}/non-milk/morning-save`,
      payload,
    );
  },

  saveMilkAdmin(sheetId: number, payload: SaveAdminCollectionsPayload) {
    return save(`/api/collections/sheet/${sheetId}/milk/admin-save`, payload);
  },

  saveNonMilkAdmin(sheetId: number, payload: SaveAdminCollectionsPayload) {
    return save(
      `/api/collections/sheet/${sheetId}/non-milk/admin-save`,
      payload,
    );
  },
};
