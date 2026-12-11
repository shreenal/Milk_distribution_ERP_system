import { useId } from "react";

import { Button } from "@/shared/components/ui/button";

import { usePaperContext } from "../context/PaperContext";
import type { usePaperReadiness } from "../queries/usePaperReadiness";
import type { AdminFormController } from "../utils/adminForm";
import { getPhaseContent } from "../utils/paperStatus";
import InlineNotice from "./InlineNotice";
import PaperError from "./PaperError";
import ReadinessResult from "./ReadinessResult";
import ReasonPrompt from "./ReasonPrompt";

type ReadinessQuery = ReturnType<typeof usePaperReadiness>;

type PaperCommitBarProps = {
  // Finalize, reopen and revert are ADMIN-only on the backend.
  isAdmin: boolean;
  form: AdminFormController;
  // Owned by the page so the module list can reflect the same check.
  readiness: ReadinessQuery;
};

// The end of the work, not its start: it sits below the modules because
// submitting is what you do once they are done. Three kinds of control, kept
// apart on purpose:
//   - Check readiness: read-only, outline.
//   - Submit / finalize: the committing action, the only solid button here.
//   - Reopen / revert: admin overrides that undo progress, quiet and tinted
//     destructive, never next to the committing action.
// The status itself is NOT restated here: the badge in the paper context bar
// names it and the stepper shows where it sits. This bar only says what to do
// when there is no button to say it.
export default function PaperCommitBar({
  isAdmin,
  form,
  readiness,
}: PaperCommitBarProps) {
  const headingId = useId();

  const {
    selectedPaper,
    selectedPaperWorkflow: workflow,
    finalizeWarnings,
    isLoading,
    submitNight,
    submitMorning,
    finalizePaper,
    reopenPaper,
    revertMorning,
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

  const hasPrimary =
    workflow?.canSubmitNight === true ||
    workflow?.canSubmitMorning === true ||
    showFinalize ||
    showFinalizeHint;

  // With a button the sentence would only repeat it. A finalized paper is
  // already said by the badge, the full stepper and the locked rows.
  const showDescription = !hasPrimary && selectedPaper.status !== "FINALIZED";

  // Warnings the paper was finalized through are only shown on that paper.
  const shownFinalizeWarnings =
    finalizeWarnings !== null &&
    finalizeWarnings.paperId === selectedPaper.id &&
    selectedPaper.status === "FINALIZED"
      ? finalizeWarnings.warnings
      : [];

  const hasReadiness = Boolean(readiness.data || readiness.error);

  const hasContent =
    showDescription ||
    hasPrimary ||
    canCheckReadiness ||
    hasReadiness ||
    shownFinalizeWarnings.length > 0 ||
    showRevert ||
    showReopen ||
    form.active !== null;

  if (!hasContent) {
    return null;
  }

  return (
    <section aria-labelledby={headingId} className="space-y-4 border-t pt-6">
      <h3 id={headingId} className="sr-only">
        Paper actions
      </h3>

      {(showDescription || canCheckReadiness || hasPrimary) && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          {showDescription && (
            <p className="min-w-0 max-w-prose text-sm text-muted-foreground">
              {phase.description}
            </p>
          )}

          {(canCheckReadiness || hasPrimary) && (
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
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

              {workflow?.canSubmitNight && (
                <Button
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
            </div>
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

      {(showRevert || showReopen) && (
        <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
          <span className="text-sm text-muted-foreground">Admin override</span>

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
    </section>
  );
}
