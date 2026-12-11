import { useMutation, useQueryClient } from "@tanstack/react-query";

import { dairiesApi } from "../api/dairies.api";
import type { CreateDairyRequest } from "../types/dairies.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateDairy() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateDairyRequest) => dairiesApi.create(data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (item) => {
      toast.add({
        type: "success",
        title: "Dairy created",
        description: `"${item.name}" was added.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dairies"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create dairy",
        description: getApiErrorMessage(error, "Failed to create dairy."),
      });
    },
  });
}
