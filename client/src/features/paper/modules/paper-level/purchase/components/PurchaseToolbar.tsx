import { AlertCircle } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";

import type { PurchaseTotals } from "../types/purchase.types";

type PurchaseToolbarProps = {
  isSaving: boolean;
  canSave: boolean;
  onSave: () => void;
  hasUnsavedChanges?: boolean;
  hasPurchaseEntries: boolean;
  totals: PurchaseTotals;
  gstApplied: boolean;
  editable: boolean;
  shortfallComment: string;
  onShortfallCommentChange: (value: string) => void;
};

export function PurchaseToolbar({
  isSaving,
  canSave,
  onSave,
  hasUnsavedChanges = false,
  hasPurchaseEntries,
  totals,
  gstApplied,
  editable,
  shortfallComment,
  onShortfallCommentChange,
}: PurchaseToolbarProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex-1">
          <h2 className="text-lg font-semibold">Purchases</h2>

          <p className="text-sm text-muted-foreground">
            Saving records every cell shown, including the pre-filled allocation
            quantities, so check each quantity before saving. Saved cells keep
            their frozen rate.
          </p>

          {/* PD-45 / PD-46: never combined into one figure. */}
          <p className="mt-1 text-xs text-muted-foreground">
            Estimated (unsaved defaults):{" "}
            <span className="font-mono">
              {totals.estimatedTotalAmount.toFixed(2)}
            </span>
            {" · "}
            Persisted (saved entries):{" "}
            <span className="font-mono">
              {totals.persistedTotalAmount.toFixed(2)}
            </span>
            {gstApplied && " · Amounts and totals include GST"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasUnsavedChanges && (
            <div className="flex items-center gap-1.5 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:bg-amber-950 dark:text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Unsaved changes</span>
            </div>
          )}

          <Button
            type="button"
            onClick={onSave}
            disabled={!canSave || isSaving}
          >
            {isSaving ? "Saving..." : "Save Purchase"}
          </Button>
        </div>
      </div>

      {editable && (
        <div className="max-w-md">
          {/* PD-41: optional, logged only. */}
          <Input
            value={shortfallComment}
            onChange={(event) => onShortfallCommentChange(event.target.value)}
            placeholder="Shortfall note (optional, logged only)"
            maxLength={1000}
            disabled={isSaving}
          />
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {!hasPurchaseEntries && !hasUnsavedChanges && (
          <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>No purchase entries saved yet</span>
          </div>
        )}
      </div>
    </div>
  );
}
