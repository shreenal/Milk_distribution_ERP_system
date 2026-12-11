import { useMutation, useQueryClient } from "@tanstack/react-query";

import { traysApi } from "../api/trays.api";
import type { UpdateTrayTypeInput } from "../types/trays.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateTray() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateTrayTypeInput }) =>
      traysApi.update(id, data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (item) => {
      toast.add({
        type: "success",
        title: "Tray type updated",
        description: `"${item.color}" was saved.`,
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
        title: "Could not update tray type",
        description: getApiErrorMessage(error, "Failed to update tray type."),
      });
    },
  });
}
