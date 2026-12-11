import { useMutation, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/shared/components/ui/toast";

import { paperApi } from "../api/paper.api";
import { paperKeys } from "../queries/paper-keys";
import { extractErrorMessage } from "../utils/error";

// PA-10.11, ADMIN: requeue ONE failed or stuck propagation row.
export function useRetryPropagationRow(
  options: { onSuccess?: (paperId: number) => void } = {},
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ outboxId }: { outboxId: number; paperId: number }) =>
      paperApi.retryPropagationRow(outboxId),

    onSuccess: (_result, variables) => {
      void queryClient.invalidateQueries({
        queryKey: paperKeys.propagationProblems,
      });
      void queryClient.invalidateQueries({ queryKey: paperKeys.auditAny });

      toast.add({
        title: "Propagation retried",
        description: "The update was queued again.",
        type: "success",
      });

      options.onSuccess?.(variables.paperId);
    },

    onError: (error) => {
      toast.add({
        title: "Retry failed",
        description: extractErrorMessage(error, "Failed to retry propagation"),
        type: "error",
      });
    },
  });
}
