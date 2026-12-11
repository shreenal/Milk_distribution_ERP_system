import { useInfiniteQuery } from "@tanstack/react-query";

import { paperApi } from "../api/paper.api";
import { paperKeys } from "./paper-keys";

export const PROBLEMS_PAGE_SIZE = 50;

// ADMIN only: FAILED propagation, plus rows stuck PENDING / PROCESSING,
// across all papers. Oldest first, paged with `afterId` (PA-10.12). A page
// shorter than the limit is the last one.
export function usePropagationProblems() {
  return useInfiniteQuery({
    queryKey: paperKeys.propagationProblems,
    queryFn: ({ pageParam }) =>
      paperApi.getPropagationProblems({
        limit: PROBLEMS_PAGE_SIZE,
        afterId: pageParam,
      }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.length < PROBLEMS_PAGE_SIZE
        ? undefined
        : lastPage[lastPage.length - 1].id,
  });
}
