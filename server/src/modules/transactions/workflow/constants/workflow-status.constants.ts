import {
  DeliverySession,
  OrderPaperStatus,
} from '../../../../generated/prisma/client.js';
import type {
  PaperStatusDescriptor,
  PaperWorkflowActions,
} from '../types/workflow.types.js';

/**
 * The paper lifecycle, as data.
 *
 * Every allowed status change lives here. WorkflowStateService.validateTransition
 * and the workflow guard read this table, so a new status or edge is one edit.
 */
export const PAPER_TRANSITIONS: Readonly<
  Record<OrderPaperStatus, readonly OrderPaperStatus[]>
> = {
  [OrderPaperStatus.DRAFT]: [OrderPaperStatus.NIGHT_SUBMITTED],

  [OrderPaperStatus.NIGHT_SUBMITTED]: [OrderPaperStatus.MORNING_SUBMITTED],

  // PA-18: an admin can step a morning-submitted paper back to night-submitted.
  [OrderPaperStatus.MORNING_SUBMITTED]: [
    OrderPaperStatus.FINALIZED,
    OrderPaperStatus.NIGHT_SUBMITTED,
  ],

  [OrderPaperStatus.FINALIZED]: [OrderPaperStatus.REOPENED],

  [OrderPaperStatus.REOPENED]: [OrderPaperStatus.FINALIZED],
};

const DRAFT_ACTIONS: PaperWorkflowActions = {
  canSubmitNight: true,
  canSubmitMorning: false,
  canFinalize: false,
  canReopen: false,
  canRevertMorning: false,
  canMarkNoOperation: true,
};

const NIGHT_SUBMITTED_ACTIONS: PaperWorkflowActions = {
  canSubmitNight: false,
  canSubmitMorning: true,
  canFinalize: false,
  canReopen: false,
  canRevertMorning: false,
  canMarkNoOperation: false,
};

const MORNING_SUBMITTED_ACTIONS: PaperWorkflowActions = {
  canSubmitNight: false,
  canSubmitMorning: false,
  canFinalize: true,
  canReopen: false,
  canRevertMorning: true,
  canMarkNoOperation: false,
};

const FINALIZED_ACTIONS: PaperWorkflowActions = {
  canSubmitNight: false,
  canSubmitMorning: false,
  canFinalize: false,
  canReopen: true,
  canRevertMorning: false,
  canMarkNoOperation: false,
};

const REOPENED_ACTIONS: PaperWorkflowActions = {
  canSubmitNight: false,
  canSubmitMorning: false,
  canFinalize: true,
  canReopen: false,
  canRevertMorning: false,
  canMarkNoOperation: false,
};

/**
 * One descriptor per status: what the paper is doing, what may still change,
 * and which actions it offers. Keep this in step with PAPER_TRANSITIONS.
 */
export const PAPER_STATUS_DESCRIPTOR: Readonly<
  Record<OrderPaperStatus, PaperStatusDescriptor>
> = {
  [OrderPaperStatus.DRAFT]: {
    status: OrderPaperStatus.DRAFT,
    completedSteps: 0,
    // VA-2.1: NIGHT and MORNING are planned independently while DRAFT.
    activeExecutionSession: DeliverySession.NIGHT,
    editableExecutionSessions: [DeliverySession.NIGHT, DeliverySession.MORNING],
    editable: ['NIGHT_ENTRIES', 'NIGHT_COLLECTIONS'],
    rules: {
      draftOnlyStructuralEdits: true,
      allowsAdminRepricing: false,
      allowsNewLinesOnMorningSave: false,
      keepsStoredFinalPricing: false,
      usesOrderedQtyUntilMorningSave: true,
      queuesCascadeOnCorrection: false,
      usesReconciliationSummary: false,
      isFinalized: false,
      isReopened: false,
    },
    actions: DRAFT_ACTIONS,
  },

  [OrderPaperStatus.NIGHT_SUBMITTED]: {
    status: OrderPaperStatus.NIGHT_SUBMITTED,
    completedSteps: 1,
    activeExecutionSession: DeliverySession.MORNING,
    editableExecutionSessions: [DeliverySession.MORNING],
    editable: [
      'MORNING_ENTRIES',
      'NIGHT_COLLECTIONS',
      'MORNING_COLLECTIONS',
      'CLIENT_TRAYS',
      'EMPLOYEE_COLLECTIONS',
      'PURCHASES',
      'ROUTE_EXPENSES',
      'ROUTE_DENOMINATIONS',
      'DIRECT_COLLECTIONS',
      'BANK_DEPOSITS',
      'DAIRY_TRAYS',
    ],
    rules: {
      draftOnlyStructuralEdits: false,
      allowsAdminRepricing: false,
      allowsNewLinesOnMorningSave: true,
      keepsStoredFinalPricing: true,
      usesOrderedQtyUntilMorningSave: true,
      queuesCascadeOnCorrection: false,
      usesReconciliationSummary: false,
      isFinalized: false,
      isReopened: false,
    },
    actions: NIGHT_SUBMITTED_ACTIONS,
  },

  [OrderPaperStatus.MORNING_SUBMITTED]: {
    status: OrderPaperStatus.MORNING_SUBMITTED,
    completedSteps: 2,
    activeExecutionSession: null,
    editableExecutionSessions: [],
    editable: ['ADMIN_COLLECTIONS'],
    rules: {
      draftOnlyStructuralEdits: false,
      allowsAdminRepricing: false,
      allowsNewLinesOnMorningSave: false,
      keepsStoredFinalPricing: false,
      usesOrderedQtyUntilMorningSave: false,
      queuesCascadeOnCorrection: false,
      usesReconciliationSummary: false,
      isFinalized: false,
      isReopened: false,
    },
    actions: MORNING_SUBMITTED_ACTIONS,
  },

  [OrderPaperStatus.FINALIZED]: {
    status: OrderPaperStatus.FINALIZED,
    completedSteps: 3,
    activeExecutionSession: null,
    editableExecutionSessions: [],
    editable: [],
    rules: {
      draftOnlyStructuralEdits: false,
      allowsAdminRepricing: false,
      allowsNewLinesOnMorningSave: false,
      keepsStoredFinalPricing: false,
      usesOrderedQtyUntilMorningSave: false,
      queuesCascadeOnCorrection: false,
      usesReconciliationSummary: false,
      isFinalized: true,
      isReopened: false,
    },
    actions: FINALIZED_ACTIONS,
  },

  [OrderPaperStatus.REOPENED]: {
    status: OrderPaperStatus.REOPENED,
    completedSteps: 2,
    activeExecutionSession: null,
    // VA-2.4: the historical vehicle allocation plan is locked after finalize.
    editableExecutionSessions: [],
    editable: [
      'MORNING_ENTRIES',
      'NIGHT_COLLECTIONS',
      'MORNING_COLLECTIONS',
      'ADMIN_COLLECTIONS',
      'CLIENT_TRAYS',
      'EMPLOYEE_COLLECTIONS',
      'PURCHASES',
      'ROUTE_EXPENSES',
      'ROUTE_DENOMINATIONS',
      'DAIRY_TRAYS',
      'DISTRIBUTOR_TRANSFERS',
    ],
    rules: {
      draftOnlyStructuralEdits: false,
      allowsAdminRepricing: true,
      allowsNewLinesOnMorningSave: false,
      keepsStoredFinalPricing: true,
      usesOrderedQtyUntilMorningSave: false,
      queuesCascadeOnCorrection: true,
      usesReconciliationSummary: true,
      isFinalized: false,
      isReopened: true,
    },
    actions: REOPENED_ACTIONS,
  },
};
