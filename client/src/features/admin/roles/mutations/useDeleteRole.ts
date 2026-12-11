import { useMutation, useQueryClient } from "@tanstack/react-query";

import { rolesApi } from "../api/roles.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => rolesApi.delete(id),

    onSuccess: () => {
      toast.add({ type: "success", title: "Role deleted" });

      return queryClient.invalidateQueries({ queryKey: ["roles"] });
    },

    onError: (error) => {
      // 409: protected role, or users still hold the role (FK restrict).
      const hint =
        getApiErrorStatus(error) === 409
          ? " Reassign the users of this role first."
          : "";

      toast.add({
        type: "error",
        title: "Could not delete role",
        description: `${getApiErrorMessage(error, "Failed to delete role.")}${hint}`,
      });
    },
  });
}
