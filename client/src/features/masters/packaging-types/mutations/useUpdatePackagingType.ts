import { useMutation, useQueryClient } from "@tanstack/react-query";

import { packagingTypesApi } from "../api/packaging-types.api";
import type { UpdatePackagingTypeRequest } from "../types/packaging-types.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdatePackagingType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: UpdatePackagingTypeRequest;
    }) => packagingTypesApi.update(id, data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (item) => {
      toast.add({
        type: "success",
        title: "Packaging type updated",
        description: `"${item.name}" was saved.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["packaging-types"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
        queryClient.invalidateQueries({ queryKey: ["tray-rules"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update packaging type",
        description: getApiErrorMessage(
          error,
          "Failed to update packaging type.",
        ),
      });
    },
  });
}
