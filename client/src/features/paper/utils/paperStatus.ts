import {
  Circle,
  Lock,
  Moon,
  RotateCcw,
  Sun,
  type LucideIcon,
} from "lucide-react";

import type { DeliverySession, OrderPaperStatus } from "../types/paper.types";

type StatusMeta = {
  label: string;
  hint: string;
  icon: LucideIcon;
  className: string;
};

// The server owns the paper state machine
// (server/src/modules/transactions/workflow/constants/workflow-status.constants.ts).
// This table is its client mirror: label and colour, lifecycle progress, and the
// phase the workflow card shows. Keep the two in step when a status changes.
type PaperStatusDescriptor = StatusMeta & {
  // Completed lifecycle steps: DRAFT 0 .. FINALIZED 3 (reopened counts as 2).
  completedSteps: number;
  phase: {
    title: string;
    description: string;
    nextAction: string | null;
    // "ACTIVE" shows the paper's active execution session; null hides it.
    session: "ACTIVE" | null;
  };
};

export const PAPER_STATUS_DESCRIPTOR: Record<
  OrderPaperStatus,
  PaperStatusDescriptor
> = {
  DRAFT: {
    label: "Draft",
    hint: "Night preparation is active",
    icon: Circle,
    className: "bg-muted text-muted-foreground",
    completedSteps: 0,
    phase: {
      title: "Night operations",
      description:
        "Complete the night operations before submitting the night session.",
      nextAction: "Complete night operations",
      session: "ACTIVE",
    },
  },
  NIGHT_SUBMITTED: {
    label: "Night submitted",
    hint: "Morning preparation is active",
    icon: Moon,
    className: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
    completedSteps: 1,
    phase: {
      title: "Morning operations",
      description:
        "Complete the morning operations before submitting the morning session.",
      nextAction: "Complete morning operations",
      session: "ACTIVE",
    },
  },
  MORNING_SUBMITTED: {
    label: "Morning submitted",
    hint: "Ready for finalization",
    icon: Sun,
    className: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    completedSteps: 2,
    phase: {
      title: "Ready for finalization",
      description:
        "Morning operations have been submitted. The paper is ready for finalization.",
      nextAction: "Complete finalization",
      session: null,
    },
  },
  FINALIZED: {
    label: "Finalized",
    hint: "Paper is locked",
    icon: Lock,
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    completedSteps: 3,
    phase: {
      title: "Paper finalized",
      description:
        "All daily operations have been completed. The paper is locked.",
      nextAction: null,
      session: null,
    },
  },
  REOPENED: {
    label: "Reopened",
    hint: "Corrections are permitted",
    icon: RotateCcw,
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
    completedSteps: 2,
    phase: {
      title: "Paper reopened",
      description:
        "The paper has been reopened for correction. Finalize it again when the corrections are done.",
      nextAction: "Complete finalization",
      session: null,
    },
  },
};

// One place for how a paper status is named and tinted.
const toStatusMeta = (descriptor: PaperStatusDescriptor): StatusMeta => ({
  label: descriptor.label,
  hint: descriptor.hint,
  icon: descriptor.icon,
  className: descriptor.className,
});

export const PAPER_STATUS_META = Object.fromEntries(
  (Object.keys(PAPER_STATUS_DESCRIPTOR) as OrderPaperStatus[]).map((status) => [
    status,
    toStatusMeta(PAPER_STATUS_DESCRIPTOR[status]),
  ]),
) as Record<OrderPaperStatus, StatusMeta>;

export const SESSION_LABEL: Record<DeliverySession, string> = {
  NIGHT: "Night",
  MORNING: "Morning",
};

export const LIFECYCLE_STEPS = [
  { key: "night", label: "Night session" },
  { key: "morning", label: "Morning session" },
  { key: "finalize", label: "Finalization" },
] as const;

// How many lifecycle steps are done. A reopened paper is waiting on
// finalization again, so it counts like MORNING_SUBMITTED.
export function getCompletedSteps(status: OrderPaperStatus): number {
  // switch (status) {
  //   case "DRAFT":
  //     return 0;
  //   case "NIGHT_SUBMITTED":
  //     return 1;
  //   case "MORNING_SUBMITTED":
  //   case "REOPENED":
  //     return 2;
  //   case "FINALIZED":
  //     return 3;
  //   default:
  //     return 0;
  // }
  return PAPER_STATUS_DESCRIPTOR[status]?.completedSteps ?? 0;
}

export function getPhaseContent(
  status: OrderPaperStatus,
  activeSession: DeliverySession | null,
) {
  // switch (status) {
  //   case "DRAFT":
  //     return {
  //       title: "Night operations",
  //       description:
  //         "Complete the night operations before submitting the night session.",
  //       nextAction: "Complete night operations",
  //       session: activeSession,
  //     };

  //   case "NIGHT_SUBMITTED":
  //     return {
  //       title: "Morning operations",
  //       description:
  //         "Complete the morning operations before submitting the morning session.",
  //       nextAction: "Complete morning operations",
  //       session: activeSession,
  //     };

  //   case "MORNING_SUBMITTED":
  //     return {
  //       title: "Ready for finalization",
  //       description:
  //         "Morning operations have been submitted. The paper is ready for finalization.",
  //       nextAction: "Complete finalization",
  //       session: null,
  //     };

  //   case "FINALIZED":
  //     return {
  //       title: "Paper finalized",
  //       description:
  //         "All daily operations have been completed. The paper is locked.",
  //       nextAction: null,
  //       session: null,
  //     };

  //   case "REOPENED":
  //     return {
  //       title: "Paper reopened",
  //       description:
  //         "The paper has been reopened for correction. Finalize it again when the corrections are done.",
  //       nextAction: "Complete finalization",
  //       session: null,
  //     };

  //   default:
  //     return {
  //       title: "Unknown status",
  //       description: "The paper has an unrecognized workflow status.",
  //       nextAction: null,
  //       session: null,
  //     };
  // }
  const descriptor = PAPER_STATUS_DESCRIPTOR[status] as
    PaperStatusDescriptor | undefined;

  if (descriptor === undefined) {
    return {
      title: "Unknown status",
      description: "The paper has an unrecognized workflow status.",
      nextAction: null,
      session: null,
    };
  }
  return {
    title: descriptor.phase.title,
    description: descriptor.phase.description,
    nextAction: descriptor.phase.nextAction,
    session: descriptor.phase.session === "ACTIVE" ? activeSession : null,
  };
}
