import { useMutation, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/shared/components/ui/toast";

import { paperApi } from "../api/paper.api";
import { paperKeys } from "../queries/paper-keys";
import { extractErrorMessage } from "../utils/error";

// PA-10.11, ADMIN: give up on ONE failed or stuck row, with a mandatory reason.
export function useDismissPropagationRow(
  options: { onSuccess?: (paperId: number) => void } = {},
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      outboxId,
      reason,
    }: {
      outboxId: number;
      paperId: number;
      reason: string;
    }) => paperApi.dismissPropagationRow(outboxId, reason),

    onSuccess: (_result, variables) => {
      void queryClient.invalidateQueries({
        queryKey: paperKeys.propagationProblems,
      });
      void queryClient.invalidateQueries({ queryKey: paperKeys.auditAny });

      toast.add({
        title: "Propagation dismissed",
        description: "The update was dismissed.",
        type: "success",
      });

      options.onSuccess?.(variables.paperId);
    },

    onError: (error) => {
      toast.add({
        title: "Dismiss failed",
        description: extractErrorMessage(
          error,
          "Failed to dismiss propagation",
        ),
        type: "error",
      });
    },
  });
}
