import { useMutation, useQueryClient } from "@tanstack/react-query";

import { groupsApi } from "../api/groups.api";
import type { UpdateGroupInput } from "../types/groups.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateGroup() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateGroupInput }) =>
      groupsApi.update(id, data),

    onSuccess: (group) => {
      toast.add({
        type: "success",
        title: "Group updated",
        description: `"${group.name}" was saved.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["groups"] }),
        queryClient.invalidateQueries({ queryKey: ["clients"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update group",
        description: getApiErrorMessage(error, "Failed to update group."),
      });
    },
  });
}
