import { useQuery } from "@tanstack/react-query";

import { paperApi } from "../api/paper.api";
import { paperKeys } from "./paper-keys";

// PA-5.9: counts and last-saved times per sheet. Refetched on mount, so
// coming back from a module page shows what was just saved.
export function usePaperProgress(paperId: number | null) {
  return useQuery({
    queryKey: paperKeys.progress(paperId),
    queryFn: () => {
      if (paperId === null) {
        throw new Error("Paper ID is required");
      }

      return paperApi.getProgress(paperId);
    },
    enabled: paperId !== null,
  });
}
