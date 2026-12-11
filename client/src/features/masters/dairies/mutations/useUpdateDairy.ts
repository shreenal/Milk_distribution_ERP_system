import { useMutation, useQueryClient } from "@tanstack/react-query";

import { dairiesApi } from "../api/dairies.api";
import type { UpdateDairyRequest } from "../types/dairies.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateDairy() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateDairyRequest }) =>
      dairiesApi.update(id, data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (item) => {
      toast.add({
        type: "success",
        title: "Dairy updated",
        description: `"${item.name}" was saved.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dairies"] }),
        queryClient.invalidateQueries({ queryKey: ["brands"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update dairy",
        description: getApiErrorMessage(error, "Failed to update dairy."),
      });
    },
  });
}
