import { useId } from "react";

import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardFooter } from "@/shared/components/ui/card";

import { usePaperContext } from "../context/PaperContext";
import type { usePaperReadiness } from "../queries/usePaperReadiness";
import type { AdminFormController } from "../utils/adminForm";
import { formatDateTime } from "../utils/format";
import { getPhaseContent } from "../utils/paperStatus";
import InlineNotice from "./InlineNotice";
import PaperError from "./PaperError";
import PaperStepper from "./PaperStepper";
import ReadinessResult from "./ReadinessResult";
import ReasonPrompt from "./ReasonPrompt";

type ReadinessQuery = ReturnType<typeof usePaperReadiness>;

type PaperWorkflowCardProps = {
  // Finalize, reopen and revert are ADMIN-only on the backend.
  isAdmin: boolean;
  form: AdminFormController;
  // Owned by the page so the module list can reflect the same check.
  readiness: ReadinessQuery;
};

// The focal point of the page, read top to bottom as one answer:
//   where the paper is (stepper, title, when each step happened)
//   -> what to do next (the only solid buttons on the page)
//   -> what came back (errors, readiness, warnings)
//   -> admin overrides, last and quiet, in the card footer.
// The status badge itself lives in the context bar; this card explains it.
export default function PaperWorkflowCard({
  isAdmin,
  form,
  readiness,
}: PaperWorkflowCardProps) {
  const headingId = useId();

  const {
    selectedPaper,
    selectedPaperWorkflow: workflow,
    selectedPaperBlockedBy,
    finalizeWarnings,
    isLoading,
    submitNight,
    submitMorning,
    finalizePaper,
    reopenPaper,
    revertMorning,
    voidPaper,
  } = usePaperContext();

  if (selectedPaper === null) {
    return null;
  }

  const phase = getPhaseContent(
    selectedPaper.status,
    workflow?.activeExecutionSession ?? null,
  );

  const canCheckReadiness =
    workflow !== null &&
    (workflow.canSubmitNight ||
      workflow.canSubmitMorning ||
      workflow.canFinalize);

  const showRevert =
    workflow?.canRevertMorning === true && isAdmin && form.active === null;
  const showReopen =
    workflow?.canReopen === true && isAdmin && form.active === null;
  const showFinalize = workflow?.canFinalize === true && isAdmin;
  const showFinalizeHint = workflow?.canFinalize === true && !isAdmin;
  // PA-21: only an empty DRAFT can be voided; the server decides if it is empty.
  const showVoid =
    isAdmin && selectedPaper.status === "DRAFT" && form.active === null;

  const hasPrimary =
    workflow?.canSubmitNight === true ||
    workflow?.canSubmitMorning === true ||
    showFinalize ||
    showFinalizeHint;

  const showAdminZone =
    showRevert ||
    showReopen ||
    showVoid ||
    form.active === "reopen" ||
    form.active === "revert" ||
    form.active === "void";

  // What has already happened to this paper, from the payload.
  const milestones: { label: string; at: string }[] = [];

  if (selectedPaper.night_entry_submitted_at) {
    milestones.push({
      label: "Night submitted",
      at: selectedPaper.night_entry_submitted_at,
    });
  }

  if (selectedPaper.morning_entry_submitted_at) {
    milestones.push({
      label: "Morning submitted",
      at: selectedPaper.morning_entry_submitted_at,
    });
  }

  if (selectedPaper.status === "FINALIZED" && selectedPaper.finalized_at) {
    milestones.push({ label: "Finalized", at: selectedPaper.finalized_at });
  }

  if (selectedPaper.status === "REOPENED" && selectedPaper.reopened_at) {
    milestones.push({ label: "Reopened", at: selectedPaper.reopened_at });
  }

  // Warnings the paper was finalized through are only shown on that paper.
  const shownFinalizeWarnings =
    finalizeWarnings !== null &&
    finalizeWarnings.paperId === selectedPaper.id &&
    selectedPaper.status === "FINALIZED"
      ? finalizeWarnings.warnings
      : [];

  return (
    <Card role="region" aria-labelledby={headingId}>
      <CardContent className="space-y-5">
        <PaperStepper status={selectedPaper.status} className="sm:max-w-md" />

        <div className="space-y-1.5">
          <h2
            id={headingId}
            className="text-xl font-semibold tracking-tight text-balance"
          >
            {phase.title}
          </h2>

          <p className="max-w-prose text-sm text-muted-foreground">
            {phase.description}
          </p>

          {milestones.length > 0 && (
            <dl className="flex flex-wrap gap-x-6 gap-y-1 pt-1 text-xs text-muted-foreground">
              {milestones.map((milestone) => (
                <div key={milestone.label} className="flex gap-1.5">
                  <dt>{milestone.label}</dt>
                  <dd className="font-medium text-foreground">
                    {formatDateTime(milestone.at)}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        {selectedPaper.status === "REOPENED" && selectedPaper.reopen_reason && (
          <InlineNotice tone="warning" title="Reopened for correction">
            <p>
              <span className="text-muted-foreground">Reopen reason: </span>
              {selectedPaper.reopen_reason}
            </p>
          </InlineNotice>
        )}

        {/* PA-5.10: advisory; the click still rechecks on the server. */}
        {workflow?.canFinalize === true && selectedPaperBlockedBy && (
          <InlineNotice tone="warning" title="Cannot be finalized yet">
            <p>{selectedPaperBlockedBy}</p>
          </InlineNotice>
        )}

        {(hasPrimary || canCheckReadiness) && (
          <div className="flex flex-wrap items-center gap-2">
            {workflow?.canSubmitNight && (
              <Button
                size="lg"
                disabled={isLoading}
                onClick={() => {
                  void submitNight();
                }}
              >
                Submit night session
              </Button>
            )}

            {workflow?.canSubmitMorning && (
              <Button
                size="lg"
                disabled={isLoading}
                onClick={() => {
                  void submitMorning();
                }}
              >
                Submit morning session
              </Button>
            )}

            {showFinalize && (
              <Button
                size="lg"
                disabled={isLoading}
                onClick={() => {
                  void finalizePaper();
                }}
              >
                Finalize paper
              </Button>
            )}

            {showFinalizeHint && (
              <span className="text-sm text-muted-foreground">
                An admin must finalize this paper.
              </span>
            )}

            {canCheckReadiness && (
              <Button
                variant="outline"
                disabled={isLoading || readiness.isFetching}
                onClick={() => {
                  void readiness.refetch();
                }}
              >
                {readiness.isFetching ? "Checking..." : "Check readiness"}
              </Button>
            )}
          </div>
        )}

        {/* A failed submit / finalize / reopen / revert lands right under the
            buttons that caused it. */}
        <PaperError scopes={["workflow"]} />

        {(readiness.data || readiness.error) && (
          <ReadinessResult
            data={readiness.data}
            error={readiness.error}
            checkedAt={readiness.dataUpdatedAt}
          />
        )}

        {shownFinalizeWarnings.length > 0 && (
          <InlineNotice tone="warning" title="Finalized with warnings">
            <ul className="list-disc space-y-1 pl-5">
              {shownFinalizeWarnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </InlineNotice>
        )}
      </CardContent>

      {showAdminZone && (
        <CardFooter className="flex-col items-stretch gap-3">
          {form.active === null && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-sm text-muted-foreground">
                Admin override
              </span>

              {showRevert && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  disabled={isLoading}
                  onClick={() => form.open("revert")}
                >
                  Revert morning submit
                </Button>
              )}

              {showReopen && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  disabled={isLoading}
                  onClick={() => form.open("reopen")}
                >
                  Reopen paper
                </Button>
              )}

              {showVoid && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  disabled={isLoading}
                  onClick={() => form.open("void")}
                >
                  Void paper
                </Button>
              )}
            </div>
          )}

          {form.active === "reopen" && (
            <ReasonPrompt
              autoFocus
              label="Reason for reopening (required)"
              confirmLabel="Confirm reopen"
              disabled={isLoading}
              value={form.reason}
              onChange={form.setReason}
              onCancel={form.close}
              onConfirm={async (reason) => {
                if (await reopenPaper(reason)) {
                  form.close();
                }
              }}
            />
          )}

          {form.active === "revert" && (
            <ReasonPrompt
              autoFocus
              label="Reason for reverting the morning submit (required)"
              confirmLabel="Confirm revert"
              disabled={isLoading}
              value={form.reason}
              onChange={form.setReason}
              onCancel={form.close}
              onConfirm={async (reason) => {
                if (await revertMorning(reason)) {
                  form.close();
                }
              }}
            />
          )}

          {form.active === "void" && (
            <ReasonPrompt
              autoFocus
              label="Reason for voiding this paper (required). Only an empty draft can be voided."
              confirmLabel="Confirm void"
              disabled={isLoading}
              value={form.reason}
              onChange={form.setReason}
              onCancel={form.close}
              onConfirm={async (reason) => {
                if (await voidPaper(reason)) {
                  form.close();
                }
              }}
            />
          )}
        </CardFooter>
      )}
    </Card>
  );
}
