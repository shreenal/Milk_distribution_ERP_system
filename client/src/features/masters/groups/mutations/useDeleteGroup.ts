import { useMutation, useQueryClient } from "@tanstack/react-query";

import { groupsApi } from "../api/groups.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteGroup() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => groupsApi.delete(id),

    onSuccess: () => {
      toast.add({ type: "success", title: "Group deleted" });

      return queryClient.invalidateQueries({ queryKey: ["groups"] });
    },

    onError: (error) => {
      // 409: the group is referenced by clients, order sheets or priorities (FK).
      const hint =
        getApiErrorStatus(error) === 409
          ? " Mark the group as inactive instead."
          : "";

      toast.add({
        type: "error",
        title: "Could not delete group",
        description: `${getApiErrorMessage(error, "Failed to delete group.")}${hint}`,
      });
    },
  });
}
