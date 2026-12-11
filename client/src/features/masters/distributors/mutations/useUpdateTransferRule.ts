import { useMutation, useQueryClient } from "@tanstack/react-query";

import { transferRulesApi } from "../api/transfer-rules.api";
import type { UpdateDistributorTransferRuleInput } from "../types/distributors.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateTransferRule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: UpdateDistributorTransferRuleInput;
    }) => transferRulesApi.update(id, data),

    // The ["transfer-rules"] prefix also covers ["transfer-rules", id].
    onSuccess: () => {
      toast.add({ type: "success", title: "Transfer rule updated" });

      return queryClient.invalidateQueries({
        queryKey: ["transfer-rules"],
      });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update transfer rule",
        description: getApiErrorMessage(
          error,
          "Failed to update transfer rule.",
        ),
      });
    },
  });
}
