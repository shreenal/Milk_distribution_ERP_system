import { useMutation, useQueryClient } from "@tanstack/react-query";

import { purchaseApi } from "../api/purchase.api";
import type { RecalculatePurchaseRatesPayload } from "../types/purchase.types";

// PD-23 (ADMIN, REOPENED only). Rates do not affect tray counts (O-8), so
// only the purchase screen is refreshed.
export function useRecalculatePurchaseRates() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      paperId,
      payload,
    }: {
      paperId: number;
      payload: RecalculatePurchaseRatesPayload;
    }) => purchaseApi.recalculateRates(paperId, payload),

    onSettled: (_data, _error, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["purchase", "paper", variables.paperId],
      });
    },
  });
}
