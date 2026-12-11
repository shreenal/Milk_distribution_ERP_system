import { http } from "@/shared/api/http";

import type {
  OrderUnitType,
  OrderUnitTypesListResponse,
  CreateOrderUnitTypeRequest,
  UpdateOrderUnitTypeRequest,
} from "../types/order-unit-types.types";

export const orderUnitTypesApi = {
  async getAll() {
    const response = await http.get<OrderUnitTypesListResponse>(
      "/api/order-unit-types",
    );

    return response.data;
  },

  async getById(id: number) {
    const response = await http.get<OrderUnitType>(
      `/api/order-unit-types/${id}`,
    );

    return response.data;
  },

  async create(data: CreateOrderUnitTypeRequest) {
    const response = await http.post<OrderUnitType>(
      "/api/order-unit-types",
      data,
    );

    return response.data;
  },

  async update(id: number, data: UpdateOrderUnitTypeRequest) {
    const response = await http.patch<OrderUnitType>(
      `/api/order-unit-types/${id}`,
      data,
    );

    return response.data;
  },

  async delete(id: number) {
    await http.delete(`/api/order-unit-types/${id}`);
  },
};
