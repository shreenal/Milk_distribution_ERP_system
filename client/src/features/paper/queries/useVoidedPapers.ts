// useVoidedPapers.ts
import { useQuery } from "@tanstack/react-query";

import { paperApi } from "../api/paper.api";
import { paperKeys } from "./paper-keys";

// PA-21 (ADMIN only): the record of papers that were voided.
export function useVoidedPapers() {
  return useQuery({
    queryKey: paperKeys.voided,
    queryFn: () => paperApi.getVoided(),
  });
}
