import { useMutation, useQueryClient } from "@tanstack/react-query";

import { purchaseApi } from "../api/purchase.api";
import type { SignOffZeroAllocationPayload } from "../types/purchase.types";

// PD-38 / PD-66. The sign-off also ensures the dairy-tray header (PD-64).
export function useSignOffZeroAllocation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      paperId,
      payload,
    }: {
      paperId: number;
      payload: SignOffZeroAllocationPayload;
    }) => purchaseApi.signOffZeroAllocation(paperId, payload),

    onSettled: (_data, _error, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["purchase", "paper", variables.paperId],
      });
      queryClient.invalidateQueries({
        queryKey: ["dairy-trays", "paper", variables.paperId],
      });
    },
  });
}
