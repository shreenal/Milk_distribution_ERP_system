import { useState } from "react";

import { Button } from "@/shared/components/ui/button";
import { formatDateTime } from "@/features/paper/utils/format";

import type {
  OrphanedPurchaseEntry,
  PurchaseZeroAllocation,
} from "../types/purchase.types";

type PurchaseNoticesProps = {
  hasStaleRows: boolean;
  hasCriticalShortfall: boolean;
  morningAllocationPending: boolean;
};

export function PurchaseNotices({
  hasStaleRows,
  hasCriticalShortfall,
  morningAllocationPending,
}: PurchaseNoticesProps) {
  return (
    <>
      {hasStaleRows && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          Some saved entries were made against an allocation that has since
          changed (highlighted cells). Review them and save again; morning
          submit is blocked until they are refreshed.
        </div>
      )}

      {hasCriticalShortfall && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          Some purchases are more than 20% below their allocation. This is a
          warning only and does not block submission.
        </div>
      )}

      {morningAllocationPending && (
        <div className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          Morning vehicle allocation hasn&apos;t been saved yet. Morning
          purchases will appear here once it is.
        </div>
      )}
    </>
  );
}

// PD-38 / PD-61 / PD-66
type PurchaseZeroAllocationNoticeProps = {
  zeroAllocation: PurchaseZeroAllocation;
  editable: boolean;
  isSigning: boolean;
  onSignOff: () => void;
};

export function PurchaseZeroAllocationNotice({
  zeroAllocation,
  editable,
  isSigning,
  onSignOff,
}: PurchaseZeroAllocationNoticeProps) {
  if (!zeroAllocation.noAllocations) {
    return null;
  }

  if (zeroAllocation.signedOffAt) {
    return (
      <div className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
        No vehicle allocation exists. Zero-allocation sign-off recorded on{" "}
        {formatDateTime(zeroAllocation.signedOffAt)}.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
      <p>
        No vehicle allocation exists for this paper. A zero-allocation sign-off
        is required before morning submit.
        {!editable &&
          " It can be recorded once the night session is submitted."}
      </p>

      {editable && (
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onSignOff}
            disabled={isSigning}
          >
            {isSigning ? "Signing off..." : "Sign off: no purchases"}
          </Button>
        </div>
      )}
    </div>
  );
}

// PD-6 / PD-7 / PD-8: orphans are never deleted by omission. They are
// resolved by deleting them explicitly, and they block morning submit.
type PurchaseOrphansProps = {
  orphans: OrphanedPurchaseEntry[];
  editable: boolean;
  disabled: boolean;
  onRemove: (entryId: number) => void;
};

export function PurchaseOrphans({
  orphans,
  editable,
  disabled,
  onRemove,
}: PurchaseOrphansProps) {
  const [confirmingId, setConfirmingId] = useState<number | null>(null);

  if (orphans.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
      <p className="font-medium">
        {orphans.length} saved purchase entr
        {orphans.length === 1 ? "y" : "ies"} can no longer be shown on the grid
        (no matching allocation). They have not been deleted, and they block
        morning submit until each one is removed.
      </p>

      <ul className="space-y-2">
        {orphans.map((orphan) => (
          <li
            key={orphan.entryId}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              {orphan.vehicleName} / {orphan.distributorName} ({orphan.category}
              ) / {orphan.productName} ({orphan.deliverySession}):{" "}
              {orphan.purchasedQty} @ {orphan.purchaseRate.toFixed(2)} ={" "}
              {orphan.purchaseAmount.toFixed(2)}
            </span>

            {editable &&
              (confirmingId === orphan.entryId ? (
                <span className="flex gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={disabled}
                    onClick={() => {
                      setConfirmingId(null);
                      onRemove(orphan.entryId);
                    }}
                  >
                    Confirm removal
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmingId(null)}
                  >
                    Cancel
                  </Button>
                </span>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={() => setConfirmingId(orphan.entryId)}
                >
                  Remove
                </Button>
              ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
