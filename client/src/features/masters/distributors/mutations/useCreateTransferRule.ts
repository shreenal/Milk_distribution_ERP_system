import { useMutation, useQueryClient } from "@tanstack/react-query";

import { transferRulesApi } from "../api/transfer-rules.api";
import type { CreateDistributorTransferRuleInput } from "../types/distributors.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateTransferRule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateDistributorTransferRuleInput) =>
      transferRulesApi.create(data),

    onSuccess: () => {
      toast.add({ type: "success", title: "Transfer rule added" });

      return queryClient.invalidateQueries({
        queryKey: ["transfer-rules"],
      });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not add transfer rule",
        description: getApiErrorMessage(error, "Failed to add transfer rule."),
      });
    },
  });
}
