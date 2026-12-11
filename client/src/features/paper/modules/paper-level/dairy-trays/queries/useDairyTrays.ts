import { useQuery } from "@tanstack/react-query";

import { dairyTraysApi } from "../api/dairy-trays.api";

export function useDairyTrays(paperId: number) {
  return useQuery({
    queryKey: ["dairy-trays", "paper", paperId],

    queryFn: () => dairyTraysApi.getPaper(paperId),

    enabled: paperId !== null && paperId > 0,

    // DT-14.5: a background refetch must not change the data under unsaved
    // edits (the draft keeps the token it started from).
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
