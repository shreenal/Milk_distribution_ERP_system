import { Loader2 } from "lucide-react";

import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { MasterSection } from "@/features/masters/shared/components/MasterSection";

import { usePaperContext } from "../context/PaperContext";
import type { PropagationSummary } from "../types/paper.types";
import type { AdminFormController } from "../utils/adminForm";
import ReasonPrompt from "./ReasonPrompt";

const STATUS_LABEL: Record<PropagationSummary["status"], string> = {
  COMPLETE: "Complete",
  IN_PROGRESS: "In progress",
  FAILED: "Failed",
};

type PropagationCardProps = {
  propagation: PropagationSummary;
  // Retry and dismiss are ADMIN-only on the backend.
  isAdmin: boolean;
  form: AdminFormController;
};

// Background tray updates started by finalize / reopen (PA-8.5, PA-9.4).
export default function PropagationCard({
  propagation,
  isAdmin,
  form,
}: PropagationCardProps) {
  const { isLoading, retryPropagation, dismissPropagation } = usePaperContext();

  const message =
    propagation.status === "IN_PROGRESS"
      ? `Downstream tray updates are still running (${propagation.pending + propagation.processing} remaining).`
      : propagation.status === "FAILED"
        ? "Some downstream tray updates failed. The next paper cannot be finalized until they are retried or dismissed."
        : `${propagation.dismissed} failed tray update(s) were dismissed by an admin.`;

  return (
    <MasterSection
      title="Tray propagation"
      action={
        <Badge
          variant={
            propagation.status === "FAILED" ? "destructive" : "secondary"
          }
        >
          {propagation.status === "IN_PROGRESS" && (
            <Loader2 className="animate-spin" aria-hidden="true" />
          )}
          {STATUS_LABEL[propagation.status]}
        </Badge>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{message}</p>

        {propagation.status === "FAILED" && (
          <>
            <ul className="divide-y rounded-lg border text-sm">
              {propagation.failures.map((failure) => (
                <li key={failure.id} className="space-y-0.5 px-3 py-2">
                  <p className="font-medium">{failure.type}</p>

                  {failure.last_error && (
                    <p className="wrap-break-word text-muted-foreground">
                      {failure.last_error}
                    </p>
                  )}
                </li>
              ))}
            </ul>

            {isAdmin ? (
              form.active === "dismiss" ? (
                <ReasonPrompt
                  autoFocus
                  label="Reason for dismissing the failed updates (required)"
                  confirmLabel="Confirm dismiss"
                  disabled={isLoading}
                  value={form.reason}
                  onChange={form.setReason}
                  onCancel={form.close}
                  onConfirm={async (reason) => {
                    if (await dismissPropagation(reason)) {
                      form.close();
                    }
                  }}
                />
              ) : (
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    disabled={isLoading || form.active !== null}
                    onClick={() => form.open("dismiss")}
                  >
                    Dismiss
                  </Button>

                  <Button
                    disabled={isLoading}
                    onClick={() => {
                      void retryPropagation();
                    }}
                  >
                    Retry propagation
                  </Button>
                </div>
              )
            ) : (
              <p className="text-sm text-muted-foreground">
                An admin must retry or dismiss this propagation.
              </p>
            )}
          </>
        )}
      </div>
    </MasterSection>
  );
}
