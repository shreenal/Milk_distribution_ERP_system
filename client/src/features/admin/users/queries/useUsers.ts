import { useQuery } from "@tanstack/react-query";

import { usersApi } from "../api/users.api";

export function useUsers() {
  return useQuery({
    queryKey: ["users"],
    queryFn: usersApi.getAll,
  });
}

export function useUserById(id: number | null) {
  return useQuery({
    queryKey: ["users", id],
    queryFn: () => usersApi.getById(id!),
    enabled: id !== null,
  });
}
