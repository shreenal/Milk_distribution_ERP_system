import { useMutation, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/shared/components/ui/toast";

import { paperApi } from "../api/paper.api";
import { paperKeys } from "../queries/paper-keys";
import { extractErrorMessage } from "../utils/error";

// PA-10.6, ADMIN: give up on the FAILED propagation rows of one paper, with a
// mandatory reason. Used from the cross-paper problems list.
export function useDismissPropagation(
  options: { onSuccess?: (paperId: number) => void } = {},
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ paperId, reason }: { paperId: number; reason: string }) =>
      paperApi.dismissPropagation(paperId, reason),

    onSuccess: (result, variables) => {
      void queryClient.invalidateQueries({
        queryKey: paperKeys.propagationProblems,
      });
      void queryClient.invalidateQueries({
        queryKey: paperKeys.auditAny,
      });

      toast.add({
        title: "Propagation dismissed",
        description: `${result.dismissed} failed update(s) were dismissed.`,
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
