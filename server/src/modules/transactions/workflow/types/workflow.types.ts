import {
  DeliverySession,
  OrderPaperStatus,
} from '../../../../generated/prisma/client.js';

/**
 * A module whose data may be edited while the paper is in a given status.
 *
 * These names are the single vocabulary shared by the lifecycle descriptor and
 * the guard methods in WorkflowStateService. Adding a status or changing what
 * it allows is a one-table edit (see constants/workflow-status.constants.ts).
 */
export type PaperEditableModule =
  | 'NIGHT_ENTRIES'
  | 'MORNING_ENTRIES'
  | 'NIGHT_COLLECTIONS'
  | 'MORNING_COLLECTIONS'
  | 'ADMIN_COLLECTIONS'
  | 'CLIENT_TRAYS'
  | 'EMPLOYEE_COLLECTIONS'
  | 'PURCHASES'
  | 'ROUTE_EXPENSES'
  | 'ROUTE_DENOMINATIONS'
  | 'DIRECT_COLLECTIONS'
  | 'BANK_DEPOSITS'
  | 'DAIRY_TRAYS'
  | 'DISTRIBUTOR_TRANSFERS';

/** The paper actions a status offers. These become PaperWorkflow flags. */
export type PaperWorkflowActions = {
  canSubmitNight: boolean;
  canSubmitMorning: boolean;
  canFinalize: boolean;
  canReopen: boolean;
  /** ADMIN may step MORNING_SUBMITTED back to NIGHT_SUBMITTED (PA-18). */
  canRevertMorning: boolean;
  /** Routes may be marked "no operation" (PA-17). */
  canMarkNoOperation: boolean;
};

/**
 * Everything the application needs to know about one paper status.
 *
 * This is the explicit paper state machine. Runtime code never tests a status
 * with `===` for these rules; it reads this descriptor.
 */
export type PaperStatusDescriptor = {
  status: OrderPaperStatus;
  /** Completed lifecycle steps: DRAFT 0 .. FINALIZED 3 (reopened counts as 2). */
  completedSteps: number;
  /** Execution session being worked on, or null when the paper is not in one. */
  activeExecutionSession: DeliverySession | null;
  /** Sessions whose vehicle allocations may still be edited. */
  editableExecutionSessions: readonly DeliverySession[];
  /** Modules whose saved data may still be edited. */
  editable: readonly PaperEditableModule[];
  actions: PaperWorkflowActions;
};
