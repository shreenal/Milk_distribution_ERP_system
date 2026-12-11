import { useMutation, useQueryClient } from "@tanstack/react-query";

import { usersApi } from "../api/users.api";
import type { UpdateUserRequest } from "../types/users.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateUserRequest }) =>
      usersApi.update(id, data),

    // The ["users"] prefix also covers ["users", id].
    onSuccess: (user) => {
      toast.add({
        type: "success",
        title: "User updated",
        description: `"${user.username}" was saved.`,
      });

      return queryClient.invalidateQueries({ queryKey: ["users"] });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update user",
        description: getApiErrorMessage(error, "Failed to update user."),
      });
    },
  });
}
