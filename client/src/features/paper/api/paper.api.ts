import { http } from "@/shared/api/http";

import type {
  CurrentPapersResponse,
  GeneratePaperPayload,
  PaperAuditQuery,
  GlobalAuditQuery,
  PaperAuditEntry,
  PaperFinalizeResponse,
  PaperGenerateResponse,
  PaperListQuery,
  PaperListResponse,
  PaperProgress,
  PaperReadiness,
  PaperReopenResponse,
  PaperResponse,
  OrderPaperStatus,
  PaperWriteResponse,
  PropagationProblem,
  PropagationSummary,
  SetSheetsNoOperationPayload,
  PropagationRetryResponse,
  PaperVoidLogEntry,
  PaperVoidResponse,
  PropagationDismissResponse,
  PropagationProblemsQuery,
  StuckPaperItem,
  SyncSheetsResponse,
} from "../types/paper.types";

export const paperApi = {
  // Paginated, newest sale date first. Not a lookup: use getByDate for that.
  async getAll(page?: number, pageSize?: number) {
    const response = await http.get<PaperListResponse>("/api/papers", {
      params: { page, pageSize },
    });

    return response.data;
  },

  // PA-5.7 / PA-5.8: filtered and sorted, with per-paper summary counts.
  // Separate from getAll so the context's first-page load is unchanged.
  async getList(query: PaperListQuery = {}) {
    const response = await http.get<PaperListResponse>("/api/papers", {
      params: { ...query, include: "summary" },
    });

    return response.data;
  },

  // PA-5.2: 404 when no paper exists for the sale date.
  async getByDate(date: string) {
    const response = await http.get<PaperResponse>(
      `/api/papers/by-date/${encodeURIComponent(date)}`,
    );

    return response.data;
  },

  // PA-5.1: the two papers alive today. Never 404s: a paper that does not
  // exist yet is `null` in `delivery` / `ordering`.
  async getCurrent() {
    const response = await http.get<CurrentPapersResponse>(
      "/api/papers/current",
    );

    return response.data;
  },

  async getById(paperId: number) {
    const response = await http.get<PaperResponse>(`/api/papers/${paperId}`);

    return response.data;
  },

  // No body: the server generates the ordering paper (PA-4). With `date`
  // earlier than the ordering date it is a backfill (PA-4.8): ADMIN only,
  // `reason` required (trimmed, at most 1000 characters).
  async generate(payload?: GeneratePaperPayload) {
    const response = await http.post<PaperGenerateResponse>(
      "/api/papers",
      payload ?? {},
    );

    return response.data;
  },

  async submitNight(paperId: number) {
    const response = await http.post<PaperWriteResponse>(
      `/api/papers/${paperId}/submit-night`,
    );

    return response.data;
  },

  async submitMorning(paperId: number) {
    const response = await http.post<PaperWriteResponse>(
      `/api/papers/${paperId}/submit-morning`,
    );

    return response.data;
  },

  // ADMIN only. `warnings` are checks the admin finalized through (PA-8.9).
  // PA-11.8: `expectedStatus` = the status the screen last saw.
  async finalize(paperId: number, expectedStatus?: OrderPaperStatus) {
    const response = await http.post<PaperFinalizeResponse>(
      `/api/papers/${paperId}/finalize`,
      expectedStatus ? { expectedStatus } : undefined,
    );

    return response.data;
  },

  // ADMIN only. `reason` is required, trimmed, at most 1000 characters.
  async reopen(
    paperId: number,
    reason: string,
    expectedStatus?: OrderPaperStatus,
  ) {
    const response = await http.post<PaperReopenResponse>(
      `/api/papers/${paperId}/reopen`,
      { reason, expectedStatus },
    );

    return response.data;
  },

  // PA-18, ADMIN only: MORNING_SUBMITTED back to NIGHT_SUBMITTED.
  // `reason` is required, trimmed, at most 1000 characters.
  async revertMorning(paperId: number, reason: string) {
    const response = await http.post<PaperWriteResponse>(
      `/api/papers/${paperId}/revert-morning`,
      { reason },
    );

    return response.data;
  },

  // PA-17: only while the paper is DRAFT. PUT since revision 4.
  async setSheetsNoOperation(
    paperId: number,
    payload: SetSheetsNoOperationPayload,
  ) {
    const response = await http.put<PaperResponse>(
      `/api/papers/${paperId}/sheets/no-operation`,
      payload,
    );

    return response.data;
  },

  // PA-19: read-only "would the next action pass?" (throttled: 30/min).
  async getReadiness(paperId: number) {
    const response = await http.get<PaperReadiness>(
      `/api/papers/${paperId}/readiness`,
    );

    return response.data;
  },

  // PA-5.9: which sheets have saved what (counts and times, no money).
  async getProgress(paperId: number) {
    const response = await http.get<PaperProgress>(
      `/api/papers/${paperId}/progress`,
    );

    return response.data;
  },

  // PA-20, ADMIN only. Newest first. `query` = filters and paging (PA-20.6).
  async getAudit(paperId: number, query?: PaperAuditQuery) {
    const response = await http.get<PaperAuditEntry[]>(
      `/api/papers/${paperId}/audit`,
      query ? { params: query } : undefined,
    );

    return response.data;
  },
  async getPropagation(paperId: number) {
    const response = await http.get<PropagationSummary>(
      `/api/papers/${paperId}/propagation`,
    );
    return response.data;
  },
  // ADMIN only. Requeues the FAILED rows of the paper.
  async retryPropagation(paperId: number) {
    const response = await http.post<PropagationRetryResponse>(
      `/api/papers/${paperId}/propagation/retry`,
    );

    return response.data;
  },

  // PA-10.6, ADMIN only. Gives up on the FAILED rows of the paper; they stay
  // as DISMISSED and stop blocking the next finalize. `reason` is required.
  async dismissPropagation(paperId: number, reason: string) {
    const response = await http.post<PropagationDismissResponse>(
      `/api/papers/${paperId}/propagation/dismiss`,
      { reason },
    );

    return response.data;
  },

  // ADMIN only. FAILED rows plus rows stuck PENDING / PROCESSING, all papers
  // (the backend returns at most 200).
  async getPropagationProblems(query?: PropagationProblemsQuery) {
    const response = await http.get<PropagationProblem[]>(
      "/api/papers/propagation/problems",
      query ? { params: query } : undefined,
    );

    return response.data;
  },

  // PA-10.11, ADMIN only: one problem row.
  async retryPropagationRow(outboxId: number) {
    const response = await http.post<PropagationRetryResponse>(
      `/api/papers/propagation/${outboxId}/retry`,
    );
    return response.data;
  },

  async dismissPropagationRow(outboxId: number, reason: string) {
    const response = await http.post<PropagationDismissResponse>(
      `/api/papers/propagation/${outboxId}/dismiss`,
      { reason },
    );
    return response.data;
  },

  // PA-4.11
  async syncSheets(paperId: number) {
    const response = await http.post<SyncSheetsResponse>(
      `/api/papers/${paperId}/sheets/sync`,
    );
    return response.data;
  },

  // PA-5.11
  async getStuck(days?: number) {
    const response = await http.get<StuckPaperItem[]>("/api/papers/stuck", {
      params: { days },
    });
    return response.data;
  },

  // PA-21, ADMIN only
  async voidPaper(paperId: number, reason: string) {
    const response = await http.post<PaperVoidResponse>(
      `/api/papers/${paperId}/void`,
      { reason },
    );
    return response.data;
  },

  async getVoided() {
    const response = await http.get<PaperVoidLogEntry[]>("/api/papers/voided");
    return response.data;
  },

  // PA-20.8, ADMIN only: the log across all papers.
  async getAuditAll(query?: GlobalAuditQuery) {
    const response = await http.get<PaperAuditEntry[]>(
      "/api/papers/audit",
      query ? { params: query } : undefined,
    );
    return response.data;
  },

  // PA-20.9 / PA-10.13, ADMIN only: CSV as a Blob for the caller to save.
  async exportAuditCsv(scope: number | "all", query?: PaperAuditQuery) {
    const url =
      scope === "all"
        ? "/api/papers/audit/export"
        : `/api/papers/${scope}/audit/export`;
    const response = await http.get<Blob>(url, {
      params: query,
      responseType: "blob",
    });
    return response.data;
  },

  async exportPropagationProblemsCsv(query?: PropagationProblemsQuery) {
    const response = await http.get<Blob>(
      "/api/papers/propagation/problems/export",
      { params: query, responseType: "blob" },
    );
    return response.data;
  },
};
