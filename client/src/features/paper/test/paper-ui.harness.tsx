/**
 * Shared helpers for the Paper UI scenario specs (features/paper/tests/).
 * Fixtures follow paper.types.ts; the workflow flags are the approved PA-13.1 table, written out (not derived).
 */
import type { ReactNode } from "react";
import { AxiosError } from "axios";
import { vi } from "vitest";

import type { PaperContextValue } from "../context/PaperContext";
import type {
  PaperFinalizeResponse,
  PaperReopenResponse,
  CurrentPapersResponse,
  PaperGenerateResponse,
  DeliverySession,
  PaperProgress,
  OrderPaperStatus,
  PropagationProblem,
  PaperDetail,
  PaperListResponse,
  PaperResponse,
  PaperSheet,
  StuckPaperItem,
  PaperWorkflow,
  PropagationSummary,
} from "../types/paper.types";

export const DATES = { delivery: "2097-03-10", ordering: "2097-03-11" };

export function workflowFor(status: OrderPaperStatus): PaperWorkflow {
  const base: PaperWorkflow = {
    status,
    activeExecutionSession: null,
    canSubmitNight: false,
    canSubmitMorning: false,
    canFinalize: false,
    canReopen: false,
    canRevertMorning: false,
    canMarkNoOperation: false,
  };
  switch (status) {
    case "DRAFT":
      return {
        ...base,
        activeExecutionSession: "NIGHT",
        canSubmitNight: true,
        canMarkNoOperation: true,
      };
    case "NIGHT_SUBMITTED":
      return {
        ...base,
        activeExecutionSession: "MORNING",
        canSubmitMorning: true,
      };
    case "MORNING_SUBMITTED":
      return { ...base, canFinalize: true, canRevertMorning: true };
    case "FINALIZED":
      return { ...base, canReopen: true };
    case "REOPENED":
      return { ...base, canFinalize: true };
  }
}

export const emptyPropagation: PropagationSummary = {
  status: "COMPLETE",
  pending: 0,
  processing: 0,
  failed: 0,
  done: 0,
  dismissed: 0,
  failures: [],
};

export function sheet(
  id: number,
  groupName = `Route ${id}`,
  noOperation = false,
  session: DeliverySession = "NIGHT",
): PaperSheet {
  return {
    id,
    order_paper_id: 7,
    group_id: id,
    delivery_session: session,
    no_operation: noOperation,
    created_at: "2097-03-01T00:00:00.000Z",
    updated_at: "2097-03-01T00:00:00.000Z",
    master_group: { id, name: groupName, delivery_session: session },
  };
}

export function paperDetail(
  o: {
    id?: number;
    status?: OrderPaperStatus;
    saleDate?: string;
    sheets?: PaperSheet[];
    reopenReason?: string | null;
  } = {},
): PaperDetail {
  const saleDate = o.saleDate ?? DATES.delivery;
  return {
    id: o.id ?? 7,
    order_date: saleDate,
    sale_date: `${saleDate}T00:00:00.000Z`,
    status: o.status ?? "DRAFT",
    night_entry_submitted_at: null,
    morning_entry_submitted_at: null,
    finalized_at: null,
    reopened_at: null,
    reopen_reason: o.reopenReason ?? null,
    created_at: "2097-03-01T00:00:00.000Z",
    updated_at: "2097-03-01T00:00:00.000Z",
    order_sheet: o.sheets ?? [sheet(1)],
  };
}

export function paperResponse(
  o: Parameters<typeof paperDetail>[0] & {
    propagation?: Partial<PropagationSummary>;
    blockedBy?: string | null;
  } = {},
): PaperResponse {
  const paper = paperDetail(o);
  return {
    paper,
    workflow: workflowFor(paper.status),
    propagation: { ...emptyPropagation, ...(o.propagation ?? {}) },
    blockedBy: o.blockedBy ?? null,
  };
}

export function currentResponse(
  o: {
    delivery?: PaperResponse | null;
    ordering?: PaperResponse | null;
    dates?: { delivery: string; ordering: string };
  } = {},
): CurrentPapersResponse {
  return {
    dates: o.dates ?? DATES,
    delivery: o.delivery === undefined ? null : o.delivery,
    ordering: o.ordering === undefined ? null : o.ordering,
  };
}

export function listResponse(papers: PaperDetail[] = []): PaperListResponse {
  return {
    total: papers.length,
    page: 1,
    pageSize: 50,
    items: papers.map((paper) => ({
      paper,
      workflow: workflowFor(paper.status),
    })),
  };
}

/** An error shaped like what axios raises for the backend's error body (message plus optional details[]). */
export function paperApiError(
  status: number,
  message: string,
  details?: string[],
) {
  return new AxiosError(message, "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    statusText: "",
    headers: {},
    config: {} as never,
    data: {
      statusCode: status,
      message,
      requestId: "req-test",
      ...(details ? { details } : {}),
    },
  });
}

/** A PaperContextValue with every action a spy; `over` replaces any part of it. */
export function makeContext(
  over: Partial<PaperContextValue> = {},
): PaperContextValue {
  return {
    papers: [],
    selectedPaper: null,
    selectedPaperId: null,
    selectedPaperWorkflow: null,
    selectedPaperPropagation: null,
    selectedPaperBlockedBy: null,
    selectedSaleDate: null,
    selectedSheetId: null,
    current: null,
    finalizeWarnings: null,
    isLoading: false,
    isUpdatingSheets: false,
    error: null,
    errorScope: null,
    selectDate: vi.fn().mockResolvedValue(undefined),
    selectSheet: vi.fn(),
    createPaper: vi.fn().mockResolvedValue(true),
    submitNight: vi.fn().mockResolvedValue(undefined),
    submitMorning: vi.fn().mockResolvedValue(undefined),
    finalizePaper: vi.fn().mockResolvedValue(undefined),
    reopenPaper: vi.fn().mockResolvedValue(true),
    revertMorning: vi.fn().mockResolvedValue(true),
    setSheetsNoOperation: vi.fn().mockResolvedValue(undefined),
    retryPropagation: vi.fn().mockResolvedValue(undefined),
    dismissPropagation: vi.fn().mockResolvedValue(true),
    syncSheets: vi.fn().mockResolvedValue(0),
    voidPaper: vi.fn().mockResolvedValue(true),
    refreshPaper: vi.fn().mockResolvedValue(undefined),
    refreshPapers: vi.fn().mockResolvedValue(undefined),
    ...over,
  };
}

/** A context showing `selected` as the selected paper, inside `current`. */
export function contextShowing(
  selected: PaperResponse,
  current: CurrentPapersResponse,
  over: Partial<PaperContextValue> = {},
): PaperContextValue {
  return makeContext({
    selectedPaper: selected.paper,
    selectedPaperId: selected.paper.id,
    selectedPaperWorkflow: selected.workflow,
    selectedPaperPropagation: selected.propagation,
    selectedPaperBlockedBy: selected.blockedBy,
    selectedSaleDate: selected.paper.sale_date.slice(0, 10),
    selectedSheetId: selected.paper.order_sheet[0]?.id ?? null,
    current,
    ...over,
  });
}

// MasterSection lives in another feature; this stub keeps title, description, action and children visible.
export function MasterSectionStub({
  title,
  description,
  action,
  children,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section>
      <h2>{title}</h2>
      {description ? <p>{description}</p> : null}
      {action}
      {children}
    </section>
  );
}

/** The finalize answer (PA-11.7, PA-8.5): the paper view plus warnings. */
export function finalizeResult(
  o: Parameters<typeof paperResponse>[0] & { warnings?: string[] } = {},
): PaperFinalizeResponse {
  return {
    ...paperResponse({ status: "FINALIZED", ...o }),
    warnings: o.warnings ?? [],
  };
}

/** The reopen answer: the paper view. */
export function reopenResult(
  o: Parameters<typeof paperResponse>[0] = {},
): PaperReopenResponse {
  return paperResponse({ status: "REOPENED", ...o });
}

/** The generate answer (PA-4.7): the paper view plus `created`. */
export function generateResult(
  o: Parameters<typeof paperResponse>[0] = {},
  created = true,
): PaperGenerateResponse {
  return { ...paperResponse(o), created };
}

/** A propagation problem row (PA-10.3) as GET /papers/propagation/problems returns it. */
export function problemRow(
  o: Partial<PropagationProblem> = {},
): PropagationProblem {
  return {
    id: 1,
    type: "CLIENT_TRAYS_FORWARD",
    paper_id: 7,
    resume_from_id: null,
    status: "FAILED",
    attempts: 5,
    last_error: "Return discrepancy: Client X",
    created_at: "2097-03-10T00:00:00.000Z",
    updated_at: "2097-03-10T00:00:00.000Z",
    paper: {
      id: 7,
      sale_date: "2097-03-10T00:00:00.000Z",
      status: "FINALIZED",
    },
    ...o,
  };
}

/** One item of GET /papers/stuck (PA-5.11). */
export function stuckItem(
  o: {
    id?: number;
    status?: OrderPaperStatus;
    saleDate?: string;
    daysOverdue?: number;
    blockedBy?: string | null;
  } = {},
): StuckPaperItem {
  const paper = paperDetail({
    id: o.id,
    status: o.status ?? "MORNING_SUBMITTED",
    saleDate: o.saleDate,
  });
  return {
    paper,
    workflow: workflowFor(paper.status),
    daysOverdue: o.daysOverdue ?? 2,
    blockedBy: o.blockedBy ?? null,
  };
}

/** An empty GET /papers/:id/progress answer (PA-5.9). */
export function progressResponse(paperId = 7): PaperProgress {
  return {
    paperId,
    status: "DRAFT",
    totals: {
      sheets: 0,
      noOperation: 0,
      withOrderLines: 0,
      orderItemsSaved: 0,
      morningEntrySaved: 0,
      clientTraysSaved: 0,
      collectionsSaved: 0,
    },
    sheets: [],
  };
}

// MasterDatePicker lives in another feature and its internals are not known here; this stub is a plain input.
export function MasterDatePickerStub({
  id,
  ariaLabel,
  placeholder,
  value,
  onChange,
}: {
  id?: string;
  ariaLabel?: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      id={id}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
