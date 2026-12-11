import { useQuery } from "@tanstack/react-query";

import { cashSettlementApi } from "../api/cash-settlement.api";

export function useCashSettlement(paperId: number) {
  return useQuery({
    queryKey: ["cash-settlement", "paper", paperId],
    queryFn: () => cashSettlementApi.getPaper(paperId),
    enabled: paperId > 0,
    // CS-18.9: no automatic refetch under unsaved edits (as Orders OD-12.10 and
    // Collections CD-8.5), so the token cannot change under them.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
