import type {
  ClientCategory,
  CreateClientCategoryRequest,
  SupplyCategory,
  UpdateClientCategoryRequest,
} from "../types/client.types";

import { http } from "@/shared/api/http";

export const clientCategoriesApi = {
  async getAll(): Promise<ClientCategory[]> {
    const response = await http.get<ClientCategory[]>("/api/client-categories");

    return response.data;
  },

  async getByClient(clientId: number): Promise<ClientCategory[]> {
    const response = await http.get<ClientCategory[]>(
      `/api/client-categories/client/${clientId}`,
    );

    return response.data;
  },

  async create(data: CreateClientCategoryRequest): Promise<ClientCategory> {
    const response = await http.post<ClientCategory>(
      "/api/client-categories",
      data,
    );

    return response.data;
  },

  async update(
    clientId: number,
    category: SupplyCategory,
    data: UpdateClientCategoryRequest,
  ): Promise<ClientCategory> {
    const response = await http.patch<ClientCategory>(
      `/api/client-categories/${clientId}/${category}`,
      data,
    );

    return response.data;
  },

  async delete(clientId: number, category: SupplyCategory): Promise<void> {
    await http.delete(`/api/client-categories/${clientId}/${category}`);
  },
};
