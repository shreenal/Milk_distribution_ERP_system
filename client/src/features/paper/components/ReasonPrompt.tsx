import { useId, type ReactNode } from "react";

import { Button } from "@/shared/components/ui/button";
import { Label } from "@/shared/components/ui/label";
import { Textarea } from "@/shared/components/ui/textarea";

import { PAPER_REASON_MAX_LENGTH } from "../utils/error";

type ReasonPromptProps = {
  label: string;
  confirmLabel: string;
  // Controlled: the parent keeps the text, so a failed request (or the
  // page re-rendering while it loads) never loses what was typed.
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  // Extra rule that must hold before confirming (e.g. a date is chosen).
  confirmDisabled?: boolean;
  // Focus the text box on mount. For forms the person just opened; leave off
  // for forms that are always on the page.
  autoFocus?: boolean;
  // Extra fields shown above the reason (e.g. a date input).
  children?: ReactNode;
  // The parent decides when to close the form: a failed request keeps the
  // typed reason.
  onConfirm: (reason: string) => void | Promise<unknown>;
  onCancel?: () => void;
};

// A mandatory, trimmed reason of at most 1000 characters. Used by every
// Paper admin override: reopen, revert morning, dismiss propagation and
// backfill (the backend applies the same rule to all of them).
export default function ReasonPrompt({
  label,
  confirmLabel,
  value,
  onChange,
  disabled = false,
  confirmDisabled = false,
  autoFocus = false,
  children,
  onConfirm,
  onCancel,
}: ReasonPromptProps) {
  const id = useId();
  const trimmed = value.trim();

  return (
    <div className="space-y-4 rounded-lg border bg-muted/30 p-4">
      {children}

      <div className="space-y-2">
        <Label htmlFor={id}>{label}</Label>

        <Textarea
          id={id}
          value={value}
          maxLength={PAPER_REASON_MAX_LENGTH}
          autoFocus={autoFocus}
          onChange={(event) => onChange(event.target.value)}
        />

        <div className="flex justify-between gap-4 text-xs text-muted-foreground">
          <span>Recorded in the audit log.</span>
          <span>
            {value.length}/{PAPER_REASON_MAX_LENGTH}
          </span>
        </div>
      </div>

      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button variant="outline" disabled={disabled} onClick={onCancel}>
            Cancel
          </Button>
        )}

        <Button
          disabled={disabled || confirmDisabled || trimmed === ""}
          onClick={() => {
            void onConfirm(trimmed);
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}
