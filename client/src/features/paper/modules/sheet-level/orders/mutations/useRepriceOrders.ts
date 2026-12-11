import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ordersApi } from "../api/orders.api";
import type { RepriceOrdersPayload } from "../types/orders.types";

// OD-17: ADMIN only, REOPENED papers only. A real reprice moves the token of
// every sheet it touched, so all open order sheets are reloaded; a dry run
// changes nothing and leaves them alone.
export function useRepriceOrders() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      paperId,
      payload,
    }: {
      paperId: number;
      payload: RepriceOrdersPayload;
    }) => ordersApi.repricePaper(paperId, payload),

    onSuccess: (result) => {
      if (result.changed) {
        void queryClient.invalidateQueries({ queryKey: ["orders", "sheet"] });
      }
    },
  });
}
