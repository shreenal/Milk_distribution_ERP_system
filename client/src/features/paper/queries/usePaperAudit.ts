import { useQuery } from "@tanstack/react-query";

import { paperApi } from "../api/paper.api";
import { paperKeys } from "./paper-keys";

// PA-20 (ADMIN only). Newest entry first.
export function usePaperAudit(paperId: number | null) {
  return useQuery({
    queryKey: paperKeys.audit(paperId),
    queryFn: () => {
      if (paperId === null) {
        throw new Error("Paper ID is required");
      }

      return paperApi.getAudit(paperId);
    },
    enabled: paperId !== null,
  });
}
