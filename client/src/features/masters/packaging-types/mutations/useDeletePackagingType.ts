import { useMutation, useQueryClient } from "@tanstack/react-query";

import { packagingTypesApi } from "../api/packaging-types.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeletePackagingType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => packagingTypesApi.delete(id),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Packaging type deleted",
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["packaging-types"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete packaging type",
        description: `${getApiErrorMessage(error, "Failed to delete packaging type.")}${getApiErrorStatus(error) === 409 ? " It is still used by products or tray rules." : ""}`,
      });
    },
  });
}
