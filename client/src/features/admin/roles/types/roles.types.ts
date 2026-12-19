/** Mirrors the backend `roles` row returned by /api/roles. */
export interface Role {
  id: number;
  name: string;
}

export type RolesListResponse = Role[];

