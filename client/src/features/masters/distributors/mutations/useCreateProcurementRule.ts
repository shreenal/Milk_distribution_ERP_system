import { useMutation, useQueryClient } from "@tanstack/react-query";

import { distributorProcurementRulesApi } from "../api/distributor-procurement-rules.api";
import type { CreateDistributorProcurementRuleRequest } from "../types/distributors.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateProcurementRule(distributorId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateDistributorProcurementRuleRequest) =>
      distributorProcurementRulesApi.create(data),

    onSuccess: () => {
      toast.add({ type: "success", title: "Procurement rule added" });

      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["distributor-procurement-rules", distributorId],
        }),
        // The product configuration view lists the same rules.
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),

        queryClient.invalidateQueries({
          queryKey: ["distributor-procurement-rules", "active"],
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
