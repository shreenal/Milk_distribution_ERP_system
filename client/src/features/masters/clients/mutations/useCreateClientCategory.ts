import { useMutation, useQueryClient } from "@tanstack/react-query";

import { clientCategoriesApi } from "../api/client-categories.api";
import type { CreateClientCategoryRequest } from "../types/client.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateClientCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateClientCategoryRequest) =>
      clientCategoriesApi.create(data),

    // The ["client-categories"] prefix also covers the per-client key.
    onSuccess: () => {
      toast.add({ type: "success", title: "Purchase category added" });

      return queryClient.invalidateQueries({ queryKey: ["client-categories"] });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not add purchase category",
        description: getApiErrorMessage(
          error,
          "Failed to add purchase category.",
        ),
      });
    },
  });
}
