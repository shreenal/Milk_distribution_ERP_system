import { useMutation, useQueryClient } from "@tanstack/react-query";

import { rolesApi } from "../api/roles.api";
import type { UpdateRoleRequest } from "../types/roles.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateRoleRequest }) =>
      rolesApi.update(id, data),

    // Users embed their role name, so the users list refreshes too.
    onSuccess: (role) => {
      toast.add({
        type: "success",
        title: "Role updated",
        description: `"${role.name}" was saved.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["roles"] }),
        queryClient.invalidateQueries({ queryKey: ["users"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update role",
        description: getApiErrorMessage(error, "Failed to update role."),
      });
    },
  });
}
