import { useMutation, useQueryClient } from "@tanstack/react-query";

import { distributorProcurementRulesApi } from "../api/distributor-procurement-rules.api";
import type { UpdateDistributorProcurementRuleRequest } from "../types/distributors.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateProcurementRule(distributorId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: UpdateDistributorProcurementRuleRequest;
    }) => distributorProcurementRulesApi.update(id, data),

    onSuccess: () => {
      toast.add({ type: "success", title: "Procurement rule updated" });

      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["distributor-procurement-rules", distributorId],
        }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),

        queryClient.invalidateQueries({
          queryKey: ["distributor-procurement-rules", "active"],
        }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update procurement rule",
        description: getApiErrorMessage(
          error,
          "Failed to update procurement rule.",
        ),
      });
    },
  });
}
