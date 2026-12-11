import { useMutation, useQueryClient } from "@tanstack/react-query";

import { TrayRulesApi } from "../api/tray-rules.api";
import type { CreateTrayRuleRequest } from "../types/products.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateTrayRule(productId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateTrayRuleRequest) => TrayRulesApi.create(data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Tray rule added",
      });

      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["product-configuration", productId],
        }),
        queryClient.invalidateQueries({ queryKey: ["tray-rules"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not add tray rule",
        description: getApiErrorMessage(error, "Failed to add tray rule."),
      });
    },
  });
}
