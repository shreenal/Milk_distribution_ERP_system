import { useQuery } from "@tanstack/react-query";

import { purchaseApi } from "../api/purchase.api";

export function usePurchase(paperId: number) {
  return useQuery({
    queryKey: ["purchase", "paper", paperId],

    queryFn: () => purchaseApi.getPaper(paperId),

    enabled: paperId > 0,

    // PD-78: no automatic refetch on window focus or reconnect, so the data
    // (and the token) cannot change under unsaved edits. It still loads on
    // mount and is refetched after every successful write.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
