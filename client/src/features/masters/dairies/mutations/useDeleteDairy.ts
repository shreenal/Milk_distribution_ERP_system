import { useMutation, useQueryClient } from "@tanstack/react-query";

import { dairiesApi } from "../api/dairies.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteDairy() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => dairiesApi.delete(id),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Dairy deleted",
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dairies"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete dairy",
        description: `${getApiErrorMessage(error, "Failed to delete dairy.")}${getApiErrorStatus(error) === 409 ? " Mark the dairy as inactive instead." : ""}`,
      });
    },
  });
}
