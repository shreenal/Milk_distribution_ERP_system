import { useMutation, useQueryClient } from "@tanstack/react-query";
import { distributorProcurementRulesApi } from "../api/distributor-procurement-rules.api";
import type { CreateDistributorProcurementRuleRequest } from "../types/products.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateProcurementRule(productId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateDistributorProcurementRuleRequest) =>
      distributorProcurementRulesApi.create(data),

    onSuccess: () => {
      toast.add({ type: "success", title: "Procurement rule added" });

      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["product-configuration", productId],
        }),
        // The Distributors page lists the same rules.
        queryClient.invalidateQueries({
          queryKey: ["distributor-procurement-rules"],
        }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not add procurement rule",
        description: getApiErrorMessage(
          error,
          "Failed to add procurement rule.",
        ),
      });
    },
  });
}
