// paper.types.ts
export const ORDER_PAPER_STATUS = {
  DRAFT: "DRAFT",
  NIGHT_SUBMITTED: "NIGHT_SUBMITTED",
  MORNING_SUBMITTED: "MORNING_SUBMITTED",
  FINALIZED: "FINALIZED",
  REOPENED: "REOPENED",
} as const;

export type OrderPaperStatus =
  (typeof ORDER_PAPER_STATUS)[keyof typeof ORDER_PAPER_STATUS];

export type DeliverySession = "NIGHT" | "MORNING";

export type SupplyCategory = "MILK" | "NON_MILK";

// Advisory only (PA-13.2): the backend re-checks every action.
export type PaperWorkflow = {
  status: OrderPaperStatus;
  activeExecutionSession: DeliverySession | null;
  canSubmitNight: boolean;
  canSubmitMorning: boolean;
  canFinalize: boolean;
  canReopen: boolean;
  // PA-18: ADMIN may step MORNING_SUBMITTED back to NIGHT_SUBMITTED.
  canRevertMorning: boolean;
  // PA-17: routes can be marked "no operation" while the paper is DRAFT.
  canMarkNoOperation: boolean;
};

export type PaperSummary = {
  id: number;
  order_date: string;
  sale_date: string;
  status: OrderPaperStatus;

  night_entry_submitted_at: string | null;
  morning_entry_submitted_at: string | null;
  finalized_at: string | null;
  reopened_at: string | null;
  reopen_reason: string | null;

  created_at: string;
  updated_at: string;
};

export type PaperSheet = {
  id: number;
  order_paper_id: number;
  group_id: number;
  delivery_session: DeliverySession;
  // PA-17: this route has no business on this paper.
  no_operation: boolean;
  created_at: string;
  updated_at: string;

  master_group: {
    id: number;
    name: string;
    delivery_session: DeliverySession;
  };
};

export type PaperDetail = PaperSummary & {
  order_sheet: PaperSheet[];
};

export type PropagationFailure = {
  id: number;
  type: string;
  attempts: number;
  last_error: string | null;
  updated_at: string;
};

// Background tray propagation after finalize / reopen (PA-8.5, PA-9.4).
// `dismissed` counts FAILED rows an admin gave up on (PA-10.6) or that a later
// successful run superseded (PA-10.7); they no longer block the next finalize.
export type PropagationSummary = {
  status: "COMPLETE" | "IN_PROGRESS" | "FAILED";
  pending: number;
  processing: number;
  failed: number;
  done: number;
  dismissed: number;
  failures: PropagationFailure[];
};

export type PaperResponse = {
  paper: PaperDetail;
  workflow: PaperWorkflow;
  propagation: PropagationSummary;
  // PA-5.10: why finalize would be refused because of the PREVIOUS paper, or null.
  blockedBy: string | null;
};

// GET /papers/current (PA-5.1). Replaces GET /papers/today.
// `delivery`: sale date today (being completed today).
// `ordering`: sale date tomorrow (being ordered today).
// Each is null when that paper does not exist yet.
export type CurrentPapersResponse = {
  dates: {
    delivery: string;
    ordering: string;
  };
  delivery: PaperResponse | null;
  ordering: PaperResponse | null;
};

export type PaperListItem = {
  paper: PaperSummary;
  workflow: PaperWorkflow;
  // Only present when requested with include=summary (PA-5.8).
  summary?: PaperListSummary;
};

// PA-5.8: counts only, never money.
export type PaperListSummary = {
  sheets: { total: number; noOperation: number };
  propagation: Omit<PropagationSummary, "failures">;
};

// GET /papers filters (PA-5.7). Dates are YYYY-MM-DD, inclusive. Leave a
// field out (undefined) when it is not set; the backend rejects repeats.
export type PaperListQuery = {
  page?: number;
  pageSize?: number;
  status?: OrderPaperStatus;
  dateFrom?: string;
  dateTo?: string;
  order?: "asc" | "desc";
};

// GET /papers without a date (paginated, newest sale date first).
export type PaperListResponse = {
  total: number;
  page: number;
  pageSize: number;
  items: PaperListItem[];
};

// POST /papers body. No body = the ordering paper. `date` earlier than the
// ordering date is a backfill (PA-4.8): ADMIN only, `reason` mandatory.
export type GeneratePaperPayload = {
  date?: string;
  reason?: string;
};

// PA-11.7: every write answers with the whole paper view.
export type PaperWriteResponse = PaperResponse;
export type PaperReopenResponse = PaperResponse;

// generate (PA-4.7): `created` is false when an existing paper was returned.
export type PaperGenerateResponse = PaperResponse & { created: boolean };

// PA-4.11
export type SyncSheetsResponse = PaperResponse & { sheetsAdded: number };

// finalize additionally returns the warnings it was finalized through
// (PA-8.9). Warnings never block; they are also stored in the audit log.
export type PaperFinalizeResponse = PaperReopenResponse & {
  warnings: string[];
};

// PA-19: what the next action would find, nothing is changed.
export type PaperReadinessAction =
  "SUBMIT_NIGHT" | "SUBMIT_MORNING" | "FINALIZE";

// PA-19.5: a step the user must take, as data (never match on message text).
export type PaperRequiredAction = "SIGN_OFF_ZERO_ALLOCATION";

// PA-19.6
export type PaperModuleKey =
  | "PAPER"
  | "ORDERS"
  | "COLLECTIONS"
  | "VEHICLE_ALLOCATION"
  | "PURCHASE"
  | "DAIRY_TRAYS"
  | "DISTRIBUTOR_TRANSFER"
  | "CASH_SETTLEMENT";

export type PaperProblemItem = {
  module: PaperModuleKey;
  sheetId: number | null;
  route: string | null;
  message: string;
};

export type PaperReadiness = {
  paperId: number;
  status: OrderPaperStatus;
  action: PaperReadinessAction | null;
  ready: boolean;
  problems: string[];
  // Same order as `problems`, one item per message.
  problemItems: PaperProblemItem[];
  warnings: string[];
  requiredActions: PaperRequiredAction[];
};

// POST /papers/:id/sheets/no-operation (PA-17).
export type SetSheetsNoOperationPayload = {
  sheetIds: number[];
  noOperation: boolean;
};

// GET /papers/:id/progress (PA-5.9): counts and last-saved times only.
export type PaperProgressSheet = {
  sheetId: number;
  groupId: number;
  groupName: string;
  deliverySession: DeliverySession;
  groupActive: boolean;
  noOperation: boolean;
  orderLines: number;
  orderItemsSavedAt: string | null;
  morningEntrySavedAt: string | null;
  clientTraysSavedAt: string | null;
  collectionsSavedAt: string | null;
};

export type PaperProgress = {
  paperId: number;
  status: OrderPaperStatus;
  totals: {
    sheets: number;
    noOperation: number;
    withOrderLines: number;
    orderItemsSaved: number;
    morningEntrySaved: number;
    clientTraysSaved: number;
    collectionsSaved: number;
  };
  sheets: PaperProgressSheet[];
};

// PA-20
export type PaperAuditAction =
  | "GENERATED"
  | "GENERATED_BACKFILL"
  | "NIGHT_SUBMITTED"
  | "MORNING_SUBMITTED"
  | "MORNING_REVERTED"
  | "FINALIZED"
  | "REOPENED"
  | "SHEET_OPERATION_CHANGED"
  | "PROPAGATION_RETRIED"
  | "PROPAGATION_DISMISSED"
  | "ORDER_REPRICED"
  | "PURCHASE_RATES_RECALCULATED"
  | "PURCHASE_TRAYS_REEVALUATED";

export type PaperAuditUser = {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
};

export type PaperAuditEntry = {
  id: number;
  order_paper_id: number;
  action: PaperAuditAction;
  from_status: OrderPaperStatus | null;
  to_status: OrderPaperStatus | null;
  user_id: number | null;
  reason: string | null;
  // Free-form JSON recorded with the action (warnings, routes, ...).
  details: unknown;
  created_at: string;
  user: PaperAuditUser | null;
  order_paper?: { id: number; sale_date: string } | null;
};

// GET /papers/:id/audit query (PA-20.6). The response stays a plain array,
// newest first; a page shorter than `limit` is the last one.
export type PaperAuditQuery = {
  action?: PaperAuditAction;
  userId?: number;
  limit?: number;
  beforeId?: number;
  dateFrom?: string; // YYYY-MM-DD, IST day, inclusive (PA-20.6)
  dateTo?: string;
};

// PA-20.8: the cross-paper log also filters by paper.
export type GlobalAuditQuery = PaperAuditQuery & { paperId?: number };

// GET /papers/propagation/problems (ADMIN): raw outbox rows that are FAILED,
// or stuck PENDING / PROCESSING, across all papers.
export type PropagationProblemStatus =
  "PENDING" | "PROCESSING" | "FAILED" | "DONE" | "DISMISSED";

export type PropagationProblem = {
  id: number;
  type: string;
  paper_id: number;
  resume_from_id: number | null;
  status: PropagationProblemStatus;
  attempts: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
  // PA-10.9. null if the paper row is gone.
  paper: { id: number; sale_date: string; status: OrderPaperStatus } | null;
};

// PA-10.12: oldest first; `afterId` = id of the last row received.
export type PropagationProblemsQuery = { limit?: number; afterId?: number };

// PA-10.4 / PA-10.6 / PA-10.11
export type PropagationRetryResponse = {
  requeued: number;
  propagation: PropagationSummary;
};
export type PropagationDismissResponse = {
  dismissed: number;
  propagation: PropagationSummary;
};

// PA-5.11
export type StuckPaperItem = {
  paper: PaperSummary;
  workflow: PaperWorkflow;
  daysOverdue: number;
  blockedBy: string | null;
};

// PA-21
export type PaperVoidResponse = {
  voided: true;
  paperId: number;
  saleDate: string;
};
export type PaperVoidLogEntry = {
  id: number;
  paper_id: number;
  order_date: string;
  sale_date: string;
  status: OrderPaperStatus;
  reason: string;
  user_id: number | null;
  details: unknown;
  created_at: string;
};
