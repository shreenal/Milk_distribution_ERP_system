import { http } from "@/shared/api/http";

import type {
  CreateRoleRequest,
  Role,
  RolesListResponse,
  UpdateRoleRequest,
} from "../types/roles.types";

export const rolesApi = {
  async getAll() {
    const response = await http.get<RolesListResponse>("/api/roles");

    return response.data;
  },

  async getById(id: number) {
    const response = await http.get<Role>(`/api/roles/${id}`);

    return response.data;
  },

  async create(data: CreateRoleRequest) {
    const response = await http.post<Role>("/api/roles", data);

    return response.data;
  },

  async update(id: number, data: UpdateRoleRequest) {
    const response = await http.patch<Role>(`/api/roles/${id}`, data);

    return response.data;
  },

  async delete(id: number) {
    await http.delete(`/api/roles/${id}`);
  },
};
