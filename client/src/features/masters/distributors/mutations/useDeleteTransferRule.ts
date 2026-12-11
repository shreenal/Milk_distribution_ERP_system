import { useMutation, useQueryClient } from "@tanstack/react-query";

import { transferRulesApi } from "../api/transfer-rules.api";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteTransferRule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => transferRulesApi.delete(id),

    onSuccess: () => {
      toast.add({ type: "success", title: "Transfer rule deleted" });

      return queryClient.invalidateQueries({
        queryKey: ["transfer-rules"],
      });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete transfer rule",
        description: getApiErrorMessage(
          error,
          "Failed to delete transfer rule.",
        ),
      });
    },
  });
}
