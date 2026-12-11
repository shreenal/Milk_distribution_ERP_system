import { useInfiniteQuery } from "@tanstack/react-query";

import { paperApi } from "../api/paper.api";
import type { PaperAuditQuery } from "../types/paper.types";
import { paperKeys } from "./paper-keys";

export const AUDIT_PAGE_SIZE = 50;

// PA-20.6 (ADMIN only). The backend has no total: a page shorter than the
// limit is the last one, and the next page starts before the oldest id seen.
export function usePaperAuditPages(
  // A paper id, "all" for the cross-paper log (PA-20.8), null = nothing yet.
  target: number | "all" | null,
  filters: Pick<PaperAuditQuery, "action" | "userId" | "dateFrom" | "dateTo">,
) {
  return useInfiniteQuery({
    queryKey: paperKeys.auditPages(target, filters),
    queryFn: ({ pageParam }) => {
      if (target === null) {
        throw new Error("Paper ID is required");
      }

      const query = {
        ...filters,
        limit: AUDIT_PAGE_SIZE,
        beforeId: pageParam,
      };

      return target === "all"
        ? paperApi.getAuditAll(query)
        : paperApi.getAudit(target, query);
    },
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.length < AUDIT_PAGE_SIZE
        ? undefined
        : lastPage[lastPage.length - 1].id,
    enabled: target !== null,
  });
}
