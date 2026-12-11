import { useMutation, useQueryClient } from "@tanstack/react-query";
import { distributorProcurementRulesApi } from "../api/distributor-procurement-rules.api";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteProcurementRule(productId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => distributorProcurementRulesApi.delete(id),

    onSuccess: () => {
      toast.add({ type: "success", title: "Procurement rule deleted" });

      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["product-configuration", productId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["distributor-procurement-rules"],
        }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete procurement rule",
        description: getApiErrorMessage(
          error,
          "Failed to delete procurement rule.",
        ),
      });
    },
  });
}
