import { OrderPaperStatus } from '../../../../generated/prisma/client.js';
import { PAPER_TRANSITIONS } from '../constants/workflow-status.constants.js';

/** True when the paper may move from `current` straight to `target`. */
export function canTransition(
  current: OrderPaperStatus,
  target: OrderPaperStatus,
): boolean {
  return PAPER_TRANSITIONS[current]?.includes(target) ?? false;
}

/** The statuses reachable from `current` in one step. */
export function allowedTransitions(
  current: OrderPaperStatus,
): readonly OrderPaperStatus[] {
  return PAPER_TRANSITIONS[current] ?? [];
}
