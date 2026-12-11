/** Mirrors the backend `userSelect` (password is never returned). */
export interface User {
  id: number;
  role_id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  role: { name: string };
}

export interface CreateUserRequest {
  role_id: number;
  username: string;
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  is_active?: boolean;
}

/** Partial of create; omit `password` to keep the current one. */
export interface UpdateUserRequest extends Partial<CreateUserRequest> {}

export type UsersListResponse = User[];
