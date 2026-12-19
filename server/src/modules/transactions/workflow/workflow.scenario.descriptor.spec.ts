/**
 * G-3: the paper status descriptor is the one table for behavior gates.
 * The expected table is written out by hand (like flags() in the Paper
 * harness), so a new status or a changed flag cannot slip through silently.
 */
import { describe, expect, it } from 'vitest';
import { OrderPaperStatus } from '../../../generated/prisma/client.js';
import type { PaperStatusRules } from './types/workflow.types.js';
import { PAPER_STATUS_DESCRIPTOR } from './constants/workflow-status.constants.js';

const ALL_FALSE: PaperStatusRules = {
  draftOnlyStructuralEdits: false,
  allowsAdminRepricing: false,
  allowsNewLinesOnMorningSave: false,
  keepsStoredFinalPricing: false,
  usesOrderedQtyUntilMorningSave: false,
  queuesCascadeOnCorrection: false,
  usesReconciliationSummary: false,
  isFinalized: false,
  isReopened: false,
};

const EXPECTED_RULES: Record<OrderPaperStatus, PaperStatusRules> = {
  DRAFT: {
    ...ALL_FALSE,
    draftOnlyStructuralEdits: true,
    usesOrderedQtyUntilMorningSave: true,
  },
  NIGHT_SUBMITTED: {
    ...ALL_FALSE,
    allowsNewLinesOnMorningSave: true,
    keepsStoredFinalPricing: true,
    usesOrderedQtyUntilMorningSave: true,
  },
  MORNING_SUBMITTED: { ...ALL_FALSE },
  FINALIZED: { ...ALL_FALSE, isFinalized: true },
  REOPENED: {
    ...ALL_FALSE,
    allowsAdminRepricing: true,
    keepsStoredFinalPricing: true,
    queuesCascadeOnCorrection: true,
    usesReconciliationSummary: true,
    isReopened: true,
  },
};

describe('G-3 paper status descriptor', () => {
  it('G-3 every status has the approved rule flags', () => {
    const statuses = Object.values(OrderPaperStatus) as OrderPaperStatus[];
    expect(Object.keys(PAPER_STATUS_DESCRIPTOR).sort()).toEqual(
      [...statuses].sort(),
    );

    for (const status of statuses) {
      expect(PAPER_STATUS_DESCRIPTOR[status].status, status).toBe(status);
      expect(PAPER_STATUS_DESCRIPTOR[status].rules, status).toEqual(
        EXPECTED_RULES[status],
      );
    }
  });
});
