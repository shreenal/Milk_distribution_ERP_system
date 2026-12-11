import { useMutation, useQueryClient } from "@tanstack/react-query";

import { traysApi } from "../api/trays.api";
import type { CreateTrayTypeInput } from "../types/trays.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateTray() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateTrayTypeInput) => traysApi.create(data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (item) => {
      toast.add({
        type: "success",
        title: "Tray type created",
        description: `"${item.color}" was added.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["trays"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create tray type",
        description: getApiErrorMessage(error, "Failed to create tray type."),
      });
    },
  });
}
