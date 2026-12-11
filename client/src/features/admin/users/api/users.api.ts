import { http } from "@/shared/api/http";

import type {
  CreateUserRequest,
  UpdateUserRequest,
  User,
  UsersListResponse,
} from "../types/users.types";

export const usersApi = {
  async getAll() {
    const response = await http.get<UsersListResponse>("/api/users");

    return response.data;
  },

  async getById(id: number) {
    const response = await http.get<User>(`/api/users/${id}`);

    return response.data;
  },

  async create(data: CreateUserRequest) {
    const response = await http.post<User>("/api/users", data);

    return response.data;
  },

  async update(id: number, data: UpdateUserRequest) {
    const response = await http.patch<User>(`/api/users/${id}`, data);

    return response.data;
  },

  async delete(id: number) {
    await http.delete(`/api/users/${id}`);
  },
};
