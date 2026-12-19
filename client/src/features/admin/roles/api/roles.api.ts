import { http } from "@/shared/api/http";

import type { Role, RolesListResponse } from "../types/roles.types";

export const rolesApi = {
  async getAll() {
    const response = await http.get<RolesListResponse>("/api/roles");

    return response.data;
  },

  async getById(id: number) {
    const response = await http.get<Role>(`/api/roles/${id}`);

    return response.data;
  },
};
