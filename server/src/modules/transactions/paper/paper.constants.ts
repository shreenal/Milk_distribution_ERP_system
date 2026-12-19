import {
  OrderPaperStatus,
  PaperAuditAction,
} from '../../../generated/prisma/client.js';

export const DATE_CONFIG = {
  MAX_FUTURE_DAYS: 30,
  TIMEZONE: 'Asia/Kolkata',

  GENERATION_SALE_DATE_OFFSET_DAYS: 1,

  // PA-4.9: how far back an admin may generate a missed paper. PLACEHOLDER
  // (PA-14.10); the same size as the tray recalculation window (CT-11.2).
  MAX_BACKDATE_DAYS: 31,
} as const;

export const PAPER_AUDIT_LIST_LIMIT = 500;

// C7: exports return the full filtered result up to this hard ceiling, then fail loudly.
export const PAPER_EXPORT_HARD_LIMIT = 100000;

export const INT32_MAX = 2147483647;
// PA-5.4: above this a page is 400 (skip = (page - 1) * size stays far below int range).
export const PAPER_LIST_MAX_PAGE = 100000;
export const PAPER_PROBLEMS_LIST_LIMIT = 200;
export const PAPER_STUCK_LIST_LIMIT = 100;
export const PAPER_STUCK_MAX_DAYS = 3650;
export const PAPER_VOIDED_LIST_LIMIT = 200;

// PA-11.3: submit-night, submit-morning and finalize run every other module's
// readiness checks (and finalize also rebuilds distributor transfers) inside one
// serializable transaction. They get their own, longer limit instead of the
// shared TRANSACTION_CONFIG.TIMEOUT_MS. PLACEHOLDER (open item PA-14.1): confirm
// against the largest real paper.
export const PAPER_TRANSACTION_TIMEOUT_MS = 30000;

export const ERROR_MESSAGES = {
  INVALID_PAPER_ID: 'Invalid paper ID provided',
  PAPER_NOT_FOUND: 'Order paper not found',

  NO_PAPERS_FOUND: 'No papers found in system',

  NO_ACTIVE_GROUPS: 'No active groups found to generate sheets',
  INVALID_STATUS_TRANSITION: (
    current: OrderPaperStatus,
    target: OrderPaperStatus,
  ) => `Cannot transition from ${current} to ${target}`,
  INVALID_DATE_FORMAT: 'Invalid date format',
  NIGHT_ALREADY_SUBMITTED: (status: OrderPaperStatus) =>
    `Night entries were already submitted (paper is ${status})`,
  MORNING_ALREADY_SUBMITTED: (status: OrderPaperStatus) =>
    `Morning entries were already submitted (paper is ${status})`,
  ALREADY_FINALIZED: 'Paper is already FINALIZED',
  ALREADY_REOPENED: 'Paper is already REOPENED',
  PREVIOUS_PAPER_NOT_FINALIZED: (saleDate: string, status: OrderPaperStatus) =>
    `Cannot finalize: the previous paper (${saleDate}) is ${status}. Finalize it first.`,
  // PA-8.4
  PREVIOUS_PAPER_PROPAGATION_FAILED: (saleDate: string) =>
    `Cannot finalize: background tray propagation for the previous paper (${saleDate}) has failed. An administrator must retry it (or dismiss it with a reason) first.`,
  FUTURE_DATE_NOT_ALLOWED: (latestSaleDate: string) =>
    `Papers cannot be generated for a future date. The latest date that can be generated is ${latestSaleDate}`,
  BACKFILL_ADMIN_ONLY:
    'Only an administrator can generate a paper for a past date',
  BACKFILL_REASON_REQUIRED:
    'A reason is required to generate a paper for a past date',
  BACKFILL_TOO_OLD: (maxDays: number) =>
    `A paper can only be generated up to ${maxDays} days back`,
  REVERT_ONLY_MORNING_SUBMITTED: (status: OrderPaperStatus) =>
    `Only a MORNING_SUBMITTED paper can be reverted to NIGHT_SUBMITTED (paper is ${status})`,
  NO_OPERATION_ONLY_DRAFT: (status: OrderPaperStatus) =>
    `Routes can only be marked or unmarked as no-operation while the paper is DRAFT (paper is ${status})`,
  SHEETS_NOT_IN_PAPER: (ids: number[], paperId: number) =>
    `Sheet(s) ${ids.join(', ')} do not belong to paper ${paperId}`,

  // Revision 3 (PA-5.7, PA-20.6): list and audit query validation.
  INVALID_STATUS_FILTER: `status must be one of ${Object.values(OrderPaperStatus).join(', ')}`,
  INVALID_SORT_ORDER: 'order must be asc or desc',
  INVALID_INCLUDE: 'include must be summary',
  DATE_RANGE_INVERTED: 'dateFrom cannot be later than dateTo',
  INVALID_AUDIT_ACTION: `action must be one of ${Object.values(PaperAuditAction).join(', ')}`,
  INVALID_AUDIT_FILTER_ID: (name: string) =>
    `${name} must be a positive integer`,
  // Revision 4
  INVALID_QUERY_INT: (name: string) => `${name} must be an integer`,
  QUERY_INT_TOO_LARGE: (name: string, max: number) =>
    `${name} must be at most ${max}`,
  INVALID_DAYS: `days must be an integer from 0 to ${PAPER_STUCK_MAX_DAYS}`,
  EXPECTED_STATUS_MISMATCH: (
    expected: OrderPaperStatus,
    actual: OrderPaperStatus,
  ) =>
    `The paper is no longer ${expected} (it is ${actual}). Reload and try again.`,
  SYNC_ONLY_DRAFT: (status: OrderPaperStatus) =>
    `Sheets can only be synced while the paper is DRAFT (paper is ${status})`,
  VOID_ONLY_DRAFT: (status: OrderPaperStatus) =>
    `Only a DRAFT paper can be voided (paper is ${status})`,
  VOID_HAS_DATA: (
    orderLines: number,
    collections: number,
    allocations: number,
  ) =>
    `This paper holds saved data and cannot be voided (order lines: ${orderLines}, collection rows: ${collections}, vehicle allocations: ${allocations})`,
  PROPAGATION_ROW_NOT_FOUND: 'Propagation row not found',
  PROPAGATION_ROW_NOT_PROBLEM:
    'This propagation row is not failed or stuck, so it cannot be retried or dismissed',
  // PA-6.4 / PA-7.4 / PA-8.6: every independent readiness failure is reported
  // together as { message, details[] }.
  NIGHT_NOT_READY: 'Night submission is not ready',
  MORNING_NOT_READY: 'Morning submission is not ready',
  FINALIZE_NOT_READY: 'Finalization is not ready',
} as const;

export const SUCCESS_MESSAGES = {
  PAPER_GENERATED: (date: string) =>
    `Order paper generated successfully for ${date}`,
  NIGHT_ENTRIES_SUBMITTED: 'Night entries submitted successfully',
  MORNING_ENTRIES_SUBMITTED: 'Morning entries submitted successfully',
  PAPER_FINALIZED: 'Order paper finalized successfully',
  PAPER_REOPENED: 'Order paper reopened successfully',
} as const;
