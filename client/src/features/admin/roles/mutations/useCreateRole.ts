import { useMutation, useQueryClient } from "@tanstack/react-query";

import { rolesApi } from "../api/roles.api";
import type { CreateRoleRequest } from "../types/roles.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateRoleRequest) => rolesApi.create(data),

    onSuccess: (role) => {
      toast.add({
        type: "success",
        title: "Role created",
        description: `"${role.name}" was added.`,
      });

      return queryClient.invalidateQueries({ queryKey: ["roles"] });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create role",
        description: getApiErrorMessage(error, "Failed to create role."),
      });
    },
  });
}
