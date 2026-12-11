import { useMutation, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/shared/components/ui/toast";

import { paperApi } from "../api/paper.api";
import { paperKeys } from "../queries/paper-keys";
import { extractErrorMessage } from "../utils/error";

// ADMIN: requeue the FAILED propagation rows of one paper. Used from the
// cross-paper problems list; the Daily Paper page uses the context action.
export function useRetryPropagation(
  options: { onSuccess?: (paperId: number) => void } = {},
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (paperId: number) => paperApi.retryPropagation(paperId),

    onSuccess: (result, paperId) => {
      void queryClient.invalidateQueries({
        queryKey: paperKeys.propagationProblems,
      });
      void queryClient.invalidateQueries({
        queryKey: paperKeys.auditAny,
      });

      toast.add({
        title: "Propagation retried",
        description: `${result.requeued} update(s) were queued again.`,
        type: "success",
      });

      options.onSuccess?.(paperId);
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
