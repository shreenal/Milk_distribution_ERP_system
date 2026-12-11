/** Mirrors the backend `roles` row returned by /api/roles. */
export interface Role {
  id: number;
  name: string;
}

export interface CreateRoleRequest {
  name: string;
}

export interface UpdateRoleRequest {
  name?: string;
}

export type RolesListResponse = Role[];

/**
 * UX hint only. Mirrors PROTECTED_ROLE_NAMES in roles.service.ts: the backend
 * role guard compares these names, so it rejects rename/delete with 409.
 */
export const PROTECTED_ROLE_NAMES = ["ADMIN", "EMPLOYEE"];
