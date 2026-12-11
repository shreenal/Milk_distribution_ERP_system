import { Button } from "@/shared/components/ui/button";

import type {
  AllocationAnomalyView,
  AllocationCoverageLine,
  StaleAllocationView,
  VehicleAllocationSubmission,
} from "../types/vehicle-allocation.types";

type VehicleAllocationStatusProps = {
  submission: VehicleAllocationSubmission;
  completionLines: AllocationCoverageLine[];
  staleAllocations: StaleAllocationView[];
  anomalies: AllocationAnomalyView[];
  // Completion figures come from the last saved allocation, not local edits.
  hasUnsavedChanges: boolean;
  canReconcile: boolean;
  isReconciling: boolean;
  onReconcile: () => void;
};

export function VehicleAllocationStatus({
  submission,
  completionLines,
  staleAllocations,
  anomalies,
  hasUnsavedChanges,
  canReconcile,
  isReconciling,
  onReconcile,
}: VehicleAllocationStatusProps) {
  const incompleteLines = completionLines.filter((line) => !line.isComplete);
  const hasWarnings = staleAllocations.length > 0 || anomalies.length > 0;

  return (
    <section className="space-y-3 rounded-lg border p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Submission status</h3>

          <p className="text-xs text-muted-foreground">
            {hasUnsavedChanges
              ? "Based on the last saved allocation. Save to update it."
              : "Based on the saved allocation."}
          </p>
        </div>

        <span
          className={
            submission.ready
              ? "rounded-md bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"
              : "rounded-md bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-700 dark:text-amber-300"
          }
        >
          {submission.ready ? "Ready to submit" : "Not ready to submit"}
        </span>
      </div>

      {incompleteLines.length > 0 && (
        <div className="space-y-1">
          <p className="font-medium">Quantities not fully allocated</p>

          <ul className="list-disc pl-5 text-muted-foreground">
            {incompleteLines.map((line) => (
              <li
                key={`${line.distributorId}-${line.category}-${line.productId}`}
              >
                {line.distributorName} ({line.category}) / {line.productName}:
                required {line.requiredQty}, allocated {line.allocatedQty}
              </li>
            ))}
          </ul>
        </div>
      )}

      {submission.hasDistributorConflict && (
        <p className="text-destructive">
          A vehicle takes one category from more than one distributor. Each
          vehicle can take a category from only one distributor per session.
        </p>
      )}

      {hasWarnings && (
        <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <p className="font-medium">
            Some saved allocations need attention. Submission is blocked until
            they are resolved.
          </p>

          <ul className="list-disc pl-5">
            {staleAllocations.map((stale) => (
              <li
                key={`stale-${stale.vehicleId}-${stale.distributorId}-${stale.category}-${stale.productId}`}
              >
                {stale.message}
              </li>
            ))}

            {anomalies.map((anomaly) => (
              <li key={`anomaly-${anomaly.id}`}>{anomaly.message}</li>
            ))}
          </ul>

          {canReconcile && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onReconcile}
              disabled={isReconciling}
            >
              {isReconciling ? "Reconciling..." : "Reconcile"}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
