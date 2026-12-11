import { useMutation, useQueryClient } from "@tanstack/react-query";

import { groupsApi } from "../api/groups.api";
import type { CreateGroupInput } from "../types/groups.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateGroup() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateGroupInput) => groupsApi.create(data),

    // The ["groups"] prefix also covers ["groups", "active"] and ["groups", id].
    onSuccess: (group) => {
      toast.add({
        type: "success",
        title: "Group created",
        description: `"${group.name}" was added.`,
      });

      return queryClient.invalidateQueries({ queryKey: ["groups"] });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create group",
        description: getApiErrorMessage(error, "Failed to create group."),
      });
    },
  });
}
