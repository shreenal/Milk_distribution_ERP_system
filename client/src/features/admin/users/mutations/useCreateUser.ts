import { useMutation, useQueryClient } from "@tanstack/react-query";

import { usersApi } from "../api/users.api";
import type { CreateUserRequest } from "../types/users.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateUserRequest) => usersApi.create(data),

    onSuccess: (user) => {
      toast.add({
        type: "success",
        title: "User created",
        description: `"${user.username}" was added.`,
      });

      return queryClient.invalidateQueries({ queryKey: ["users"] });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create user",
        description: getApiErrorMessage(error, "Failed to create user."),
      });
    },
  });
}
