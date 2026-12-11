import { useState } from "react";

import { Button } from "@/shared/components/ui/button";
import { Label } from "@/shared/components/ui/label";
import { Textarea } from "@/shared/components/ui/textarea";
import { toast } from "@/shared/components/ui/toast";
import { extractErrorMessage } from "@/features/paper/utils/error";
import type { OrderPaperStatus } from "@/features/paper/types/paper.types";

import { useSavePurchase } from "../mutations/useSavePurchase";
import { useRecalculatePurchaseRates } from "../mutations/useRecalculatePurchaseRates";

type PurchaseAdminPanelProps = {
  paperId: number;
  // The current purchasePaperUpdatedAt (PD-13).
  token: string | null;
  status: OrderPaperStatus;
  // workflow.editable: purge and tray re-evaluation need an editable paper.
  editable: boolean;
  // True while the page holds unsaved local edits.
  disabled: boolean;
};

// Render for ADMIN only (the backend enforces it: PD-10, PD-23, PD-34).
export function PurchaseAdminPanel({
  paperId,
  token,
  status,
  editable,
  disabled,
}: PurchaseAdminPanelProps) {
  const [reason, setReason] = useState("");
  const [confirmingPurge, setConfirmingPurge] = useState(false);

  const save = useSavePurchase();
  const recalculate = useRecalculatePurchaseRates();

  const busy = save.isPending || recalculate.isPending || disabled;
  const trimmedReason = reason.trim();

  const fail = (error: unknown, title: string) =>
    toast.add({
      title,
      description: extractErrorMessage(error, title),
      type: "error",
    });

  // PD-34
  const handleReevaluateTrays = () => {
    save.mutate(
      {
        paperId,
        payload: {
          entries: [],
          expectedUpdatedAt: token,
          reevaluateTrays: true,
          ...(trimmedReason ? { reason: trimmedReason } : {}),
        },
      },
      {
        onSuccess: (result) =>
          toast.add({
            title: result.changed
              ? "Tray types re-evaluated"
              : "No tray type changed",
            type: result.changed ? "success" : "info",
          }),
        onError: (error) => fail(error, "Failed to re-evaluate tray types"),
      },
    );
  };

  // PD-10: only scope is the whole paper; exclusive of every other field.
  const handlePurge = () => {
    setConfirmingPurge(false);

    save.mutate(
      {
        paperId,
        payload: {
          entries: [],
          expectedUpdatedAt: token,
          purgeAll: true,
          purgeScope: "PAPER",
          ...(trimmedReason ? { reason: trimmedReason } : {}),
        },
      },
      {
        onSuccess: (result) =>
          toast.add({
            title: "Purchases purged",
            description: `${result.deletedEntryIds.length} entr${
              result.deletedEntryIds.length === 1 ? "y" : "ies"
            } deleted.`,
            type: "success",
          }),
        onError: (error) => fail(error, "Failed to purge purchases"),
      },
    );
  };

  // PD-23: REOPENED only, reason mandatory, all-or-nothing.
  const handleRecalculate = () => {
    recalculate.mutate(
      {
        paperId,
        payload: { expectedUpdatedAt: token, reason: trimmedReason },
      },
      {
        onSuccess: (result) =>
          toast.add({
            title: result.changed ? "Rates recalculated" : "No rate changed",
            description: result.changed
              ? `${result.recalculatedEntries} entr${
                  result.recalculatedEntries === 1 ? "y" : "ies"
                } updated.`
              : undefined,
            type: result.changed ? "success" : "info",
          }),
        onError: (error) => fail(error, "Failed to recalculate rates"),
      },
    );
  };

  return (
    <section className="space-y-3 rounded-lg border p-4 text-sm">
      <div>
        <h3 className="text-base font-semibold">Administrator tools</h3>
        <p className="text-xs text-muted-foreground">
          {disabled
            ? "Save or discard your edits before using these tools."
            : "These act on the saved purchases of this paper."}
        </p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="purchase-admin-reason">
          Reason (required for rate recalculation, otherwise logged)
        </Label>
        <Textarea
          id="purchase-admin-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={1000}
          disabled={busy}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy || status !== "REOPENED" || trimmedReason === ""}
          onClick={handleRecalculate}
          title="Only while the paper is REOPENED"
        >
          Recalculate rates
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy || !editable}
          onClick={handleReevaluateTrays}
        >
          Re-evaluate tray types
        </Button>

        {confirmingPurge ? (
          <>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={handlePurge}
            >
              Confirm: delete ALL purchases of this paper
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmingPurge(false)}
            >
              Cancel
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={busy || !editable}
            onClick={() => setConfirmingPurge(true)}
          >
            Purge all purchases
          </Button>
        )}
      </div>
    </section>
  );
}
