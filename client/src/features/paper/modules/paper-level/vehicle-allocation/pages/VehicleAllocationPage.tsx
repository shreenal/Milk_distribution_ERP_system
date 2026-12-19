import { useMemo, useState } from "react";
import axios from "axios";
import type { CellValueChangedEvent } from "ag-grid-community";

import { usePaperContext } from "@/features/paper/context";
import { extractErrorMessage } from "@/features/paper/utils/error";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";

import {
  VehicleAllocationToolbar,
  VehicleAllocationSection,
  VehicleAllocationGroupSummary,
  VehicleAllocationStatus,
} from "../components";

import { Tabs, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { useVehicleAllocation } from "../queries/useVehicleAllocation";
import { useSaveVehicleAllocation } from "../mutations/useSaveVehicleAllocation";
import { useReconcileVehicleAllocation } from "../mutations/useReconcileVehicleAllocation";
import { isTimeoutConflict } from "../api/vehicle-allocation.api";
import { toast } from "@/shared/components/ui/toast";
import { flattenProductFields } from "@/shared/utils/flattenProductFields";

import type { DeliverySession } from "@/features/paper/types/paper.types";

import type {
  SaveVehicleAllocationPayload,
  VehicleAllocationDeletionConfirmationError,
  VehicleAllocationRow,
  VehicleAllocationWriteResponse,
  VehicleAllocationGrid as VehicleAllocationGridData,
} from "../types/vehicle-allocation.types";

// Local edits. `token` and `base` are captured when editing starts, so the save
// is checked against the data the user actually edited (VA-9.2) even if the
// query refetches in the background, and cleared cells can be sent as explicit
// zeros (VA-5.4).
type Draft = {
  token: string | null;
  base: VehicleAllocationGridData[];
  grids: VehicleAllocationGridData[];
};

const cellKey = (
  grid: VehicleAllocationGridData,
  vehicleId: number,
  productId: number,
) => `${vehicleId}_${grid.distributor.id}_${grid.category}_${productId}`;

// The backend answers a save that would drop stored rows with 400 +
// `droppedAllocations` (VA-5.4).
function getDeletionConfirmation(
  error: unknown,
): VehicleAllocationDeletionConfirmationError | null {
  if (!axios.isAxiosError(error)) {
    return null;
  }

  const body = error.response?.data as
    Partial<VehicleAllocationDeletionConfirmationError> | undefined;

  return Array.isArray(body?.droppedAllocations) &&
    body.droppedAllocations.length > 0
    ? (body as VehicleAllocationDeletionConfirmationError)
    : null;
}

// The session belongs to the page and survives a paper change. Everything
// below it is scoped to one paper by remounting the content under the id, so
// no effect has to clear the draft afterwards.
export default function VehicleAllocationPage() {
  const { selectedPaperId } = usePaperContext();

  const [session, setSession] = useState<DeliverySession>("NIGHT");

  return (
    <VehicleAllocationContent
      key={selectedPaperId ?? "none"}
      session={session}
      onSessionChange={setSession}
    />
  );
}

type VehicleAllocationContentProps = {
  session: DeliverySession;
  onSessionChange: (session: DeliverySession) => void;
};

function VehicleAllocationContent({
  session,
  onSessionChange,
}: VehicleAllocationContentProps) {
  const { selectedPaperId } = usePaperContext();

  const paperId = selectedPaperId ?? 0;

  const { data, isLoading, isError, error } = useVehicleAllocation(
    paperId,
    session,
  );

  const saveMutation = useSaveVehicleAllocation();
  const reconcileMutation = useReconcileVehicleAllocation();

  const [draft, setDraft] = useState<Draft | null>(null);

  const [pendingDeletionConfirmation, setPendingDeletionConfirmation] =
    useState<VehicleAllocationDeletionConfirmationError | null>(null);

  // May be multi-line: a message followed by one "• detail" line per problem.
  const [writeError, setWriteError] = useState<string | null>(null);

  // AG Grid writes edited values straight into the row objects it is given.
  // Give it a copy, so `data.allocations` stays pristine and can serve as the
  // base for detecting cleared cells.
  const loadedAllocations = data?.allocations;
  const loadedCopy = useMemo(
    () => structuredClone(loadedAllocations ?? []),
    [loadedAllocations],
  );

  const currentAllocations = draft?.grids ?? loadedCopy;

  const editable = data?.workflow.editable ?? false;

  const allocationSections = useMemo(() => {
    return currentAllocations.map((allocation) => ({
      allocation,
    }));
  }, [currentAllocations]);

  const handleAllocationChange = (
    event: CellValueChangedEvent<VehicleAllocationRow>,
    allocation: VehicleAllocationGridData,
  ) => {
    const field = event.colDef.field;

    if (!field || !data) {
      return;
    }

    const value = Number(event.newValue ?? 0);

    setDraft((current) => {
      const source: Draft = current ?? {
        token: data.vehicleAllocationPaperUpdatedAt,
        base: data.allocations,
        grids: loadedCopy,
      };

      return {
        ...source,
        grids: source.grids.map((grid) => {
          if (
            grid.distributor.id !== allocation.distributor.id ||
            grid.category !== allocation.category ||
            grid.brand.id !== allocation.brand.id
          ) {
            return grid;
          }

          return {
            ...grid,
            rows: grid.rows.map((row) =>
              row.vehicleId === event.data.vehicleId
                ? {
                    ...row,
                    [field]: value,
                  }
                : row,
            ),
          };
        }),
      };
    });
  };

  // VA-5.1 / VA-5.4: a save is the whole intended allocation. Cells with a
  // quantity are sent; a cell the user cleared is sent as an explicit 0 (which
  // deletes it without confirmation). Cells that were 0 and still are, are left
  // out, as they are not stored rows.
  const buildPayload = (
    source: Draft,
    confirmDeletions: boolean,
  ): SaveVehicleAllocationPayload => {
    const baseValues = new Map<string, number>();

    for (const grid of source.base) {
      for (const row of grid.rows) {
        for (const { productId, value } of flattenProductFields(row)) {
          baseValues.set(cellKey(grid, row.vehicleId, productId), value);
        }
      }
    }

    return {
      allocations: source.grids.flatMap((grid) =>
        grid.rows.flatMap((row) =>
          flattenProductFields(row)
            .filter(
              ({ productId, value }) =>
                value > 0 ||
                (baseValues.get(cellKey(grid, row.vehicleId, productId)) ?? 0) >
                  0,
            )
            .map(({ productId, value }) => ({
              vehicleId: row.vehicleId,
              distributorId: grid.distributor.id,
              category: grid.category,
              productId,
              allocatedQty: value,
            })),
        ),
      ),

      session,

      // VA-9.2: always sent. null only while nothing has been saved yet.
      expectedUpdatedAt: source.token,

      confirmDeletions,
    };
  };

  const showWriteResult = (
    result: VehicleAllocationWriteResponse,
    savedTitle: string,
  ) => {
    if (result.flaggedAnomalies > 0) {
      toast.add({
        title: savedTitle,
        description: `${result.flaggedAnomalies} invalid allocation(s) were removed. See the warnings below.`,
        type: "warning",
      });
      return;
    }

    toast.add({
      title: result.changed ? savedTitle : "No changes to save",
      type: result.changed ? "success" : "info",
    });
  };

  // VA-14.5 / VA-9.7: a 409 meaning "changed" discards the edits and reloads
  // (the hooks refetch). A "took too long, nothing was saved" 409 keeps the
  // edits. Other failures list their details (VA-8.1, VA-5.x).
  const handleWriteError = (error: unknown, fallback: string) => {
    if (getApiErrorStatus(error) === 409 && !isTimeoutConflict(error)) {
      setDraft(null);
      setPendingDeletionConfirmation(null);
      toast.add({
        title: "Allocation changed",
        description:
          "The allocation changed since you loaded it. It has been reloaded; re-apply your changes.",
        type: "error",
      });
      return;
    }

    setWriteError(extractErrorMessage(error, fallback));
  };

  const handleSave = (confirmDeletions = false) => {
    if (!editable || !data) {
      return;
    }

    // Saving without edits is valid: it refreshes stale snapshots and cleans
    // invalid rows (VA-6.3, VA-6.4).
    const source: Draft = draft ?? {
      token: data.vehicleAllocationPaperUpdatedAt,
      base: data.allocations,
      grids: data.allocations,
    };

    setWriteError(null);

    saveMutation.mutate(
      {
        paperId,
        payload: buildPayload(source, confirmDeletions),
      },
      {
        onSuccess: (result) => {
          setDraft(null);
          setPendingDeletionConfirmation(null);
          showWriteResult(result, "Allocation saved");
        },
        onError: (err) => {
          const confirmation = getDeletionConfirmation(err);

          if (confirmation) {
            setPendingDeletionConfirmation(confirmation);
            return;
          }

          handleWriteError(err, "Failed to save vehicle allocation");
        },
      },
    );
  };

  const handleConfirmDeletionsAndSave = () => {
    setPendingDeletionConfirmation(null);
    handleSave(true);
  };

  const handleReconcile = () => {
    if (!editable || !data) {
      return;
    }

    setWriteError(null);

    reconcileMutation.mutate(
      {
        paperId,
        payload: {
          session,
          expectedUpdatedAt: data.vehicleAllocationPaperUpdatedAt,
        },
      },
      {
        onSuccess: (result) => {
          showWriteResult(result, "Allocation reconciled");
        },
        onError: (err) =>
          handleWriteError(err, "Failed to reconcile vehicle allocation"),
      },
    );
  };

  const handleDiscard = () => {
    setDraft(null);
    setPendingDeletionConfirmation(null);
    setWriteError(null);
  };

  const handleSessionChange = (nextSession: DeliverySession) => {
    onSessionChange(nextSession);

    // Clear local edits from the previous session.
    handleDiscard();
  };

  if (selectedPaperId === null) {
    return (
      <div className="py-12 text-center text-sm text-destructive">
        No paper selected.
      </div>
    );
  }

  // VA-14.6: invalid rows and unresolved flags are cleaned by reconcile.
  const hasInvalidOrFlagged =
    (data?.staleAllocations.some((stale) => stale.kind === "INVALID") ??
      false) ||
    (data?.anomalies.length ?? 0) > 0;

  return (
    <div className="space-y-6">
      <Tabs
        value={session}
        onValueChange={(value) => handleSessionChange(value as DeliverySession)}
      >
        <TabsList variant="line">
          <TabsTrigger value="NIGHT">Night</TabsTrigger>

          <TabsTrigger value="MORNING">Morning</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading && (
        <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
          Loading vehicle allocation...
        </div>
      )}

      {isError && (
        <div className="py-12 text-center text-sm text-destructive">
          {getApiErrorMessage(error, "Failed to load vehicle allocation.")}
        </div>
      )}

      {!isLoading && !isError && data && (
        <>
          <VehicleAllocationToolbar
            isSaving={saveMutation.isPending}
            canSave={editable}
            hasUnsavedChanges={draft !== null}
            onSave={() => handleSave(false)}
            onDiscard={handleDiscard}
          />

          {!editable && (
            <p className="text-sm text-muted-foreground">
              The {session === "NIGHT" ? "night" : "morning"} allocation is
              read-only while the paper is {data.workflow.status}.
            </p>
          )}

          {writeError && (
            <div
              role="alert"
              className="whitespace-pre-line rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-100"
            >
              {writeError}
            </div>
          )}

          {pendingDeletionConfirmation && (
            <div className="flex flex-col gap-3 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
              <div className="font-medium">
                Saving will remove{" "}
                {pendingDeletionConfirmation.droppedAllocations.length}{" "}
                previously saved allocation
                {pendingDeletionConfirmation.droppedAllocations.length === 1
                  ? ""
                  : "s"}{" "}
                that{" "}
                {pendingDeletionConfirmation.droppedAllocations.length === 1
                  ? "is"
                  : "are"}{" "}
                not included in this save. This cannot be undone.
              </div>

              <ul className="list-disc pl-5">
                {pendingDeletionConfirmation.droppedAllocations.map(
                  (allocation) => (
                    <li
                      key={`${allocation.vehicleId}-${allocation.distributorId}-${allocation.category}-${allocation.productId}`}
                    >
                      {allocation.vehicleName} / {allocation.distributorName} (
                      {allocation.category}) / {allocation.productName}:{" "}
                      {allocation.allocatedQty}
                    </li>
                  ),
                )}
              </ul>

              <div className="flex gap-2">
                <button
                  type="button"
                  className="rounded-md bg-red-600 px-3 py-1.5 text-white"
                  onClick={handleConfirmDeletionsAndSave}
                >
                  Confirm and Save
                </button>

                <button
                  type="button"
                  className="rounded-md border px-3 py-1.5"
                  onClick={() => setPendingDeletionConfirmation(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <VehicleAllocationStatus
            submission={data.submission}
            completionLines={data.completion.lines}
            staleAllocations={data.staleAllocations}
            anomalies={data.anomalies}
            hasUnsavedChanges={draft !== null}
            canReconcile={editable && hasInvalidOrFlagged && draft === null}
            isReconciling={reconcileMutation.isPending}
            onReconcile={handleReconcile}
          />

          <VehicleAllocationGroupSummary summaries={data.groupSummaries} />

          <section className="space-y-8">
            {allocationSections.map(({ allocation }) => (
              <section
                key={`${allocation.category}-${allocation.distributor.id}-${allocation.brand.id}`}
                className="space-y-4 rounded-lg border p-4"
              >
                <div className="space-y-2">
                  <h5 className="text-sm font-medium">Vehicle Allocation</h5>

                  <VehicleAllocationSection
                    allocation={allocation}
                    editable={editable}
                    onCellValueChanged={handleAllocationChange}
                  />
                </div>
              </section>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
