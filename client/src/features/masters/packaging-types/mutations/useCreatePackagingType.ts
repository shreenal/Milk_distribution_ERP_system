import { useMutation, useQueryClient } from "@tanstack/react-query";

import { packagingTypesApi } from "../api/packaging-types.api";
import type { CreatePackagingTypeRequest } from "../types/packaging-types.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreatePackagingType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreatePackagingTypeRequest) =>
      packagingTypesApi.create(data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (item) => {
      toast.add({
        type: "success",
        title: "Packaging type created",
        description: `"${item.name}" was added.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["packaging-types"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create packaging type",
        description: getApiErrorMessage(
          error,
          "Failed to create packaging type.",
        ),
      });
    },
  });
}
