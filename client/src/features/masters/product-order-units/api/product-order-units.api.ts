import { http } from "@/shared/api/http";

import type {
  ProductOrderUnit,
  ProductOrderUnitsListResponse,
  CreateProductOrderUnitRequest,
  UpdateProductOrderUnitRequest,
} from "../types/product-order-units.types";

export const productOrderUnitsApi = {
  async getAll() {
    const response = await http.get<ProductOrderUnitsListResponse>(
      "/api/product-order-units",
    );

    return response.data;
  },

  async getById(id: number) {
    const response = await http.get<ProductOrderUnit>(
      `/api/product-order-units/${id}`,
    );

    return response.data;
  },

  async create(data: CreateProductOrderUnitRequest) {
    const response = await http.post<ProductOrderUnit>(
      "/api/product-order-units",
      data,
    );

    return response.data;
  },

  async update(id: number, data: UpdateProductOrderUnitRequest) {
    const response = await http.patch<ProductOrderUnit>(
      `/api/product-order-units/${id}`,
      data,
    );

    return response.data;
  },

  async delete(id: number) {
    await http.delete(`/api/product-order-units/${id}`);
  },
};
