import { useMutation, useQueryClient } from "@tanstack/react-query";

import { usersApi } from "../api/users.api";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => usersApi.delete(id),

    onSuccess: () => {
      toast.add({ type: "success", title: "User deleted" });

      return queryClient.invalidateQueries({ queryKey: ["users"] });
    },

    // 409 messages come from the backend (last active admin, or the user
    // appears in audit / sign-off / void records: deactivate instead).
    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete user",
        description: getApiErrorMessage(error, "Failed to delete user."),
      });
    },
  });
}
