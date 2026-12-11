import { useMutation, useQueryClient } from "@tanstack/react-query";

import { traysApi } from "../api/trays.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteTray() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => traysApi.delete(id),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Tray type deleted",
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["trays"] }),
        queryClient.invalidateQueries({ queryKey: ["tray-rules"] }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete tray type",
        description: `${getApiErrorMessage(error, "Failed to delete tray type.")}${getApiErrorStatus(error) === 409 ? " Mark the tray type as inactive instead." : ""}`,
      });
    },
  });
}
