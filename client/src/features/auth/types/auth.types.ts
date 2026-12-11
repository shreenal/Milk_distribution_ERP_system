/** Roles known to the backend RolesGuard. */
export type UserRole = "ADMIN" | "EMPLOYEE";

export interface LoginRequest {
  username: string;
  password: string;
}

export interface User {
  id: number;
  username: string;
  role: UserRole;
}

/**
 * Backend login/refresh response body. The refresh token is NOT part of it:
 * the server keeps it in an httpOnly cookie that scripts cannot read.
 */
export interface AuthSession {
  accessToken: string;
  user: User;
}

export type LoginResponse = AuthSession;

export type RefreshResponse = AuthSession;

export type MeResponse = User;
