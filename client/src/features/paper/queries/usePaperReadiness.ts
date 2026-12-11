import { useQuery } from "@tanstack/react-query";

import { paperApi } from "../api/paper.api";
import { paperKeys } from "./paper-keys";

// PA-19: "would the next action pass?" Nothing is changed on the server.
// The query never runs on its own: the caller asks for it with `refetch()`
// (the endpoint is throttled to 30 requests a minute).
export function usePaperReadiness(
  paperId: number | null,
  status: string | null,
) {
  return useQuery({
    queryKey: paperKeys.readiness(paperId, status),
    queryFn: () => {
      if (paperId === null) {
        throw new Error("Paper ID is required");
      }

      return paperApi.getReadiness(paperId);
    },
    enabled: false,
    // A readiness answer describes the data at that moment; never reuse an
    // old one once the component is gone.
    gcTime: 0,
    retry: false,
  });
}
