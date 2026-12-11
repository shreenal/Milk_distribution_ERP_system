import { http } from "@/shared/api/http";
import type {
  DistributorProductPriority,
  CreateDistributorProductPriorityRequest,
  UpdateDistributorProductPriorityRequest,
} from "../types/products.types";

export const distributorProductPrioritiesApi = {
  async getAll() {
    const response = await http.get<DistributorProductPriority[]>(
      "/api/distributor-product-priorities",
    );
    return response.data;
  },

  async getActive() {
    const response = await http.get<DistributorProductPriority[]>(
      "/api/distributor-product-priorities/active",
    );
    return response.data;
  },

  async getById(id: number) {
    const response = await http.get<DistributorProductPriority>(
      `/api/distributor-product-priorities/${id}`,
    );
    return response.data;
  },

  async getByGroupAndProduct(groupId: number, productId: number) {
    const response = await http.get<DistributorProductPriority[]>(
      `/api/distributor-product-priorities/group/${groupId}/product/${productId}`,
    );
    return response.data;
  },

  async create(data: CreateDistributorProductPriorityRequest) {
    const response = await http.post<DistributorProductPriority>(
      "/api/distributor-product-priorities",
      data,
    );
    return response.data;
  },

  async update(id: number, data: UpdateDistributorProductPriorityRequest) {
    const response = await http.patch<DistributorProductPriority>(
      `/api/distributor-product-priorities/${id}`,
      data,
    );
    return response.data;
  },

  async delete(id: number) {
    await http.delete(`/api/distributor-product-priorities/${id}`);
  },
};
