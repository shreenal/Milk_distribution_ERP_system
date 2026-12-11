import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { paperApi } from "../api/paper.api";
import type { PaperListQuery } from "../types/paper.types";
import { paperKeys } from "./paper-keys";

// PA-5.7 / PA-5.8: the paper history list. The previous page stays on screen
// while the next one loads.
export function usePaperList(query: PaperListQuery) {
  return useQuery({
    queryKey: paperKeys.list(query),
    queryFn: () => paperApi.getList(query),
    placeholderData: keepPreviousData,
  });
}
