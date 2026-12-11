import { useQuery } from "@tanstack/react-query";

import { rolesApi } from "../api/roles.api";

export function useRoles() {
  return useQuery({
    queryKey: ["roles"],
    queryFn: rolesApi.getAll,
  });
}

export function useRoleById(id: number | null) {
  return useQuery({
    queryKey: ["roles", id],
    queryFn: () => rolesApi.getById(id!),
    enabled: id !== null,
  });
}
