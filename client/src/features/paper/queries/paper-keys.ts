// Query keys for the Paper module's react-query hooks.
import type { PaperAuditQuery, PaperListQuery } from "../types/paper.types";
export const paperKeys = {
  all: ["paper"] as const,

  // PA-19. The status is part of the key so a readiness result is never
  // reused after the paper moved to another status.
  readiness: (paperId: number | null, status: string | null) =>
    ["paper", "readiness", paperId, status] as const,

  // Every audit query, one paper or all. Prefix of audit() and auditPages().
  auditAny: ["paper", "audit"] as const,
  // PA-20
  audit: (paperId: number | null) => ["paper", "audit", paperId] as const,

  // PA-20.6: filtered, cursor-paged audit. Starts with the key above, so
  // invalidating `audit(paperId)` refreshes these too.
  // `target`: a paper id, "all" (PA-20.8) or null (nothing selected yet).
  auditPages: (
    target: number | "all" | null,
    filters: Pick<PaperAuditQuery, "action" | "userId" | "dateFrom" | "dateTo">,
  ) => ["paper", "audit", target, "pages", filters] as const,
  // PA-5.9
  progress: (paperId: number | null) => ["paper", "progress", paperId] as const,

  // PA-5.7 / PA-5.8
  list: (query: PaperListQuery) => ["paper", "list", query] as const,

  // Cross-paper propagation problems (admin).
  propagationProblems: ["paper", "propagation", "problems"] as const,

  // A paper looked up by its sale date (admin audit lookup).
  byDate: (date: string | null) => ["paper", "by-date", date] as const,

  // PA-5.11
  stuck: (days: number) => ["paper", "stuck", days] as const,

  // PA-21
  voided: ["paper", "voided"] as const,
};
