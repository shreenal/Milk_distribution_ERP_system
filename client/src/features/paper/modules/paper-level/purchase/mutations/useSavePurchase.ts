import { useMutation, useQueryClient } from "@tanstack/react-query";

import { classifyPurchaseConflict } from "../utils/purchase-conflict";
import { purchaseApi } from "../api/purchase.api";
import type { SavePurchasePayload } from "../types/purchase.types";

export function useSavePurchase() {
  const queryClient = useQueryClient();

  const invalidatePurchase = (paperId: number) =>
    queryClient.invalidateQueries({
      queryKey: ["purchase", "paper", paperId],
    });

  return useMutation({
    mutationFn: ({
      paperId,
      payload,
    }: {
      paperId: number;
      payload: SavePurchasePayload;
    }) => purchaseApi.save(paperId, payload),

    onSuccess: (data, variables) => {
      invalidatePurchase(variables.paperId);

      // PD-19: the save recalculates Dairy Trays in the same transaction.
      if (data.changed) {
        queryClient.invalidateQueries({
          queryKey: ["dairy-trays", "paper", variables.paperId],
        });
      }
    },

    // PD-12 / PD-77: reload only when the 409 means the data changed. A timeout
    // 409 and a 409 with details[] changed nothing, so the screen is left alone.
    onError: (error, variables) => {
      if (classifyPurchaseConflict(error) === "RELOAD") {
        invalidatePurchase(variables.paperId);
      }
    },
  });
}
