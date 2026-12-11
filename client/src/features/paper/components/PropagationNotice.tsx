import { Loader2 } from "lucide-react";

import { Button } from "@/shared/components/ui/button";

import { usePaperContext } from "../context/PaperContext";
import type { PropagationSummary } from "../types/paper.types";
import type { AdminFormController } from "../utils/adminForm";
import InlineNotice from "./InlineNotice";
import PaperError from "./PaperError";
import ReasonPrompt from "./ReasonPrompt";

const STATUS_LABEL: Record<PropagationSummary["status"], string> = {
  COMPLETE: "Complete",
  IN_PROGRESS: "In progress",
  FAILED: "Failed",
};

type PropagationNoticeProps = {
  propagation: PropagationSummary;
  // Retry and dismiss are ADMIN-only on the backend.
  isAdmin: boolean;
  form: AdminFormController;
};

// Background tray updates started by finalize / reopen (PA-8.5, PA-9.4). A
// condition of the paper, so it is a notice in the same slot and grammar as the
// other notices (not a card of its own); the reason prompt opens right under
// it, and a failed retry / dismiss is reported right under it too.
export default function PropagationNotice({
  propagation,
  isAdmin,
  form,
}: PropagationNoticeProps) {
  const { isLoading, retryPropagation, dismissPropagation } = usePaperContext();

  const failed = propagation.status === "FAILED";

  const message =
    propagation.status === "IN_PROGRESS"
      ? `Downstream tray updates are still running (${propagation.pending + propagation.processing} remaining).`
      : failed
        ? "Some downstream tray updates failed. The next paper cannot be finalized until they are retried or dismissed."
        : `${propagation.dismissed} failed tray update(s) were dismissed by an admin.`;

  return (
    <div className="space-y-3">
      <InlineNotice
        tone={failed ? "error" : "info"}
        title={`Tray propagation · ${STATUS_LABEL[propagation.status]}`}
      >
        <p className="flex items-center gap-2">
          {propagation.status === "IN_PROGRESS" && (
            <Loader2
              className="size-4 shrink-0 animate-spin"
              aria-hidden="true"
            />
          )}
          {message}
        </p>

        {failed && (
          <ul className="space-y-1">
            {propagation.failures.map((failure) => (
              <li key={failure.id}>
                <p className="font-medium">{failure.type}</p>

                {failure.last_error && (
                  <p className="wrap-break-word text-muted-foreground">
                    {failure.last_error}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}

        {failed && !isAdmin && (
          <p className="text-muted-foreground">
            An admin must retry or dismiss this propagation.
          </p>
        )}

        {failed && isAdmin && form.active !== "dismiss" && (
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              disabled={isLoading || form.active !== null}
              onClick={() => form.open("dismiss")}
            >
              Dismiss
            </Button>

            <Button
              variant="outline"
              size="sm"
              disabled={isLoading}
              onClick={() => {
                void retryPropagation();
              }}
            >
              Retry propagation
            </Button>
          </div>
        )}
      </InlineNotice>

      <PaperError scopes={["propagation"]} />

      {failed && isAdmin && form.active === "dismiss" && (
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
      )}
    </div>
  );
}
