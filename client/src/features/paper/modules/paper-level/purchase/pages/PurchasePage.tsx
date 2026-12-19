import { useCallback, useEffect, useMemo, useState } from "react";
import type { CellValueChangedEvent } from "ag-grid-community";

import {
  PurchaseAdminPanel,
  PurchaseNotices,
  PurchaseOrphans,
  PurchaseSection,
  PurchaseToolbar,
  PurchaseZeroAllocationNotice,
} from "../components";

import { usePaperContext } from "@/features/paper/context";
import { useAuthStore } from "@/features/auth/store/authStore";
import { extractErrorMessage } from "@/features/paper/utils/error";
import { classifyPurchaseConflict } from "../utils/purchase-conflict";
import { toast } from "@/shared/components/ui/toast";
import { usePurchase } from "../queries/usePurchase";
import { useSavePurchase } from "../mutations/useSavePurchase";
import { useSignOffZeroAllocation } from "../mutations/useSignOffZeroAllocation";

import type {
  PurchaseCellMeta,
  PurchaseGridItem,
  PurchaseRow,
  SavePurchaseEntry,
  SavePurchasePayload,
} from "../types/purchase.types";

const QTY_FIELD = /^product_(\d+)$/;

// Local edits. `token` is captured when editing starts so the save is checked
// against the data the user actually edited (PD-12), even if the query
// refetches in the background.
type Draft = {
  token: string | null;
  grids: PurchaseGridItem[];
};

const isSameGrid = (a: PurchaseGridItem, b: PurchaseGridItem) =>
  a.distributor.id === b.distributor.id &&
  a.category === b.category &&
  a.brand.id === b.brand.id;

// What a save sends. Every cell that has an allocation or a saved entry is
// sent with the quantity shown (the employee reviews it first). Cells marked
// for removal go to deletedEntryIds instead (PD-5, PD-11).
function collectSave(grids: PurchaseGridItem[]) {
  const entries: SavePurchaseEntry[] = [];
  const deletedEntryIds: number[] = [];

  for (const grid of grids) {
    for (const row of grid.rows) {
      for (const field of Object.keys(row)) {
        const match = QTY_FIELD.exec(field);
        if (!match) continue;

        const meta = row[`${field}_meta`] as PurchaseCellMeta | undefined;
        if (!meta) continue; // nothing can be purchased in this cell

        if (row[`${field}_deleted`] === true) {
          if (meta.entryId !== null) deletedEntryIds.push(meta.entryId);
          continue;
        }

        // A saved entry whose allocation is gone cannot be saved (PD-4);
        // it can only be removed.
        if (meta.sourceAllocationId === null) continue;

        entries.push({
          vehicleId: row.vehicleId,
          deliverySession: row.deliverySession,
          distributorId: grid.distributor.id,
          category: grid.category,
          productId: Number(match[1]),
          purchasedQty: Number(row[field] ?? 0),
          // PD-4: echo the current allocation.
          sourceAllocationId: meta.sourceAllocationId,
          ...(meta.sourceAllocatedQty !== null
            ? { sourceAllocatedQty: meta.sourceAllocatedQty }
            : {}),
        });
      }
    }
  }

  return { entries, deletedEntryIds };
}

// Mount the editor under the paper id: React discards the draft, the comment
// and the write error in the same commit, so no effect is needed.
export default function PurchasePage() {
  const { selectedPaperId } = usePaperContext();

  return <PurchaseContent key={selectedPaperId ?? "none"} />;
}

function PurchaseContent() {
  const { selectedPaperId } = usePaperContext();
  const paperId = selectedPaperId ?? 0;

  const isAdmin = useAuthStore((state) => state.user?.role === "ADMIN");

  const { data, isLoading, isError, error } = usePurchase(paperId);
  const savePurchase = useSavePurchase();
  const signOff = useSignOffZeroAllocation();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [shortfallComment, setShortfallComment] = useState("");

  // May be multi-line: a message followed by one "• detail" line per problem.
  const [writeError, setWriteError] = useState<string | null>(null);

  // AG Grid writes edited values straight into the row objects it is given.
  // Give it a copy, so `data.purchases` stays pristine.
  const loadedPurchases = data?.purchases;
  const loadedCopy = useMemo(
    () => structuredClone(loadedPurchases ?? []),
    [loadedPurchases],
  );

  const currentPurchases = draft?.grids ?? loadedCopy;
  const editable = data?.workflow.editable ?? false;

  const pending = useMemo(
    () => collectSave(currentPurchases),
    [currentPurchases],
  );

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (draft !== null) {
        e.preventDefault();
        e.returnValue = "";
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [draft]);

  const updateRow = useCallback(
    (
      purchase: PurchaseGridItem,
      vehicleId: number,
      session: PurchaseRow["deliverySession"],
      update: (row: PurchaseRow) => PurchaseRow,
    ) => {
      if (!data) return;

      setDraft((current) => {
        const source: Draft = current ?? {
          token: data.purchasePaperUpdatedAt,
          grids: loadedCopy,
        };

        return {
          ...source,
          grids: source.grids.map((grid) =>
            !isSameGrid(grid, purchase)
              ? grid
              : {
                  ...grid,
                  rows: grid.rows.map((row) =>
                    row.vehicleId === vehicleId &&
                    row.deliverySession === session
                      ? update(row)
                      : row,
                  ),
                },
          ),
        };
      });
    },
    [data, loadedCopy],
  );

  const handleCellValueChanged = useCallback(
    (event: CellValueChangedEvent<PurchaseRow>, purchase: PurchaseGridItem) => {
      const field = event.colDef.field;

      // The grid's value parser already enforced 0..allocated, 2 decimals.
      if (!field || !QTY_FIELD.test(field) || !event.data) return;

      const value = Number(event.newValue ?? 0);
      const varianceField = `${field}_variance`;

      updateRow(
        purchase,
        event.data.vehicleId,
        event.data.deliverySession,
        (row) => {
          // Variance is backend-owned; drop it rather than show a figure that
          // no longer matches the quantity. It returns after save + refetch.
          const { [varianceField]: _variance, ...rest } = row;

          return { ...rest, [field]: value } as PurchaseRow;
        },
      );
    },
    [updateRow],
  );

  // PD-5: mark / unmark a saved entry for deletion on the next save.
  const handleToggleRemove = useCallback(
    (row: PurchaseRow, field: string, purchase: PurchaseGridItem) => {
      const deletedField = `${field}_deleted`;

      updateRow(purchase, row.vehicleId, row.deliverySession, (current) => ({
        ...current,
        [deletedField]: current[deletedField] !== true,
      }));
    },
    [updateRow],
  );

  // PD-77: a 409 meaning "the data changed" (stale token, first-save race,
  // exhausted retries) discards the draft and reloads (the hook refetches).
  // A timeout 409 ("took too long, nothing was saved") and a 409 that carries
  // details[] (a dairy return conflict: nothing changed) keep the edits and
  // show the message. Every other failure keeps the edits and lists its
  // details (PD-56).
  const handleWriteError = (err: unknown, fallback: string) => {
    if (classifyPurchaseConflict(err) === "RELOAD") {
      setDraft(null);
      toast.add({
        title: "Purchase data changed",
        description:
          "The purchase data changed since you loaded it. It has been reloaded; re-apply your changes.",
        type: "error",
      });
      return;
    }

    setWriteError(extractErrorMessage(err, fallback));
  };

  const handleSave = () => {
    if (!editable || !data) return;

    const source: Draft = draft ?? {
      token: data.purchasePaperUpdatedAt,
      grids: loadedCopy,
    };
    const { entries, deletedEntryIds } = collectSave(source.grids);
    const note = shortfallComment.trim();

    const payload: SavePurchasePayload = {
      entries,
      // PD-12: always sent. null only while nothing has been saved yet.
      expectedUpdatedAt: source.token,
      ...(deletedEntryIds.length > 0 ? { deletedEntryIds } : {}),
      ...(note ? { shortfallComment: note } : {}),
    };

    setWriteError(null);

    savePurchase.mutate(
      { paperId, payload },
      {
        onSuccess: (result) => {
          setDraft(null);
          setShortfallComment("");

          toast.add({
            title: result.changed ? "Purchase saved" : "No changes to save",
            type: result.changed ? "success" : "info",
          });

          // PD-3 / PD-48 / PD-63: entries left out of the save, by reason.
          if (result.ignoredEntries.length > 0) {
            const count = (reason: string) =>
              result.ignoredEntries.filter((e) => e.reason === reason).length;
            const missing = count("MISSING_CONFIGURATION");
            const exceeds = count("UNCHANGED_EXCEEDS_ALLOCATION");
            const neverSaved = count("NOT_ALLOCATED_AND_NOT_SAVED");

            const parts: string[] = [];
            if (neverSaved > 0)
              parts.push(
                `${neverSaved} zero entr${neverSaved === 1 ? "y was" : "ies were"} never allocated or saved.`,
              );
            if (missing > 0)
              parts.push(
                `${missing} zero entr${missing === 1 ? "y has" : "ies have"} a missing link, rate or order-unit configuration.`,
              );
            if (exceeds > 0)
              parts.push(
                `${exceeds} saved entr${exceeds === 1 ? "y is" : "ies are"} above a lowered allocation and was left unchanged. Lower it or remove it before submitting.`,
              );

            toast.add({
              title: `${result.ignoredEntries.length} entr${
                result.ignoredEntries.length === 1 ? "y was" : "ies were"
              } not stored`,
              description: parts.join(" "),
              type: "warning",
            });
          }

          // PD-41
          if (result.shortfallWarnings.length > 0) {
            toast.add({
              title: "Critical shortfall",
              description: `${result.shortfallWarnings.length} purchase(s) are more than 20% below their allocation. This does not block submission.`,
              type: "warning",
            });
          }
        },
        onError: (err) => handleWriteError(err, "Failed to save purchase"),
      },
    );
  };

  // PD-8: an orphan is resolved by explicit deletion.
  const handleRemoveOrphan = (entryId: number) => {
    if (!data) return;

    setWriteError(null);

    savePurchase.mutate(
      {
        paperId,
        payload: {
          entries: [],
          expectedUpdatedAt: data.purchasePaperUpdatedAt,
          deletedEntryIds: [entryId],
        },
      },
      {
        onSuccess: () => toast.add({ title: "Entry removed", type: "success" }),
        onError: (err) => handleWriteError(err, "Failed to remove entry"),
      },
    );
  };

  // PD-38 / PD-66
  const handleSignOff = () => {
    if (!data) return;

    setWriteError(null);

    signOff.mutate(
      {
        paperId,
        payload: { expectedUpdatedAt: data.purchasePaperUpdatedAt },
      },
      {
        onSuccess: (result) =>
          toast.add({
            title: result.changed
              ? "Zero-allocation sign-off recorded"
              : "Already signed off",
            type: result.changed ? "success" : "info",
          }),
        onError: (err) => handleWriteError(err, "Failed to record sign-off"),
      },
    );
  };

  if (selectedPaperId === null) {
    return (
      <div className="py-12 text-center text-sm text-destructive">
        No paper selected. Please select a paper to view purchases.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        Loading purchases...
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="py-12 text-center">
        <div className="mb-2 text-sm text-destructive">
          Failed to load purchases.
        </div>
        <div className="text-xs text-muted-foreground">
          {extractErrorMessage(error, "Please try again.")}
        </div>
      </div>
    );
  }

  const hasUnsavedChanges = draft !== null;
  const isWriting = savePurchase.isPending || signOff.isPending;

  // Saving records every shown cell (PD-39 / decision B), so it is available
  // whenever there is something to send or to delete.
  const canSave =
    editable &&
    (pending.entries.length > 0 || pending.deletedEntryIds.length > 0);

  return (
    <div className="space-y-6">
      <PurchaseToolbar
        isSaving={savePurchase.isPending}
        canSave={canSave}
        onSave={handleSave}
        hasUnsavedChanges={hasUnsavedChanges}
        hasPurchaseEntries={data.hasPurchaseEntries}
        totals={data.totals}
        gstApplied={data.gstApplied}
        editable={editable}
        shortfallComment={shortfallComment}
        onShortfallCommentChange={setShortfallComment}
      />

      {writeError && (
        <div
          role="alert"
          className="whitespace-pre-line rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-100"
        >
          {writeError}
        </div>
      )}

      <PurchaseNotices
        hasStaleRows={data.hasStaleRows}
        hasCriticalShortfall={data.hasCriticalShortfall}
        morningAllocationPending={data.morningAllocationPending}
      />

      <PurchaseZeroAllocationNotice
        zeroAllocation={data.zeroAllocation}
        editable={editable}
        isSigning={signOff.isPending}
        onSignOff={handleSignOff}
      />

      <PurchaseOrphans
        orphans={data.orphanedEntries}
        editable={editable}
        disabled={hasUnsavedChanges || isWriting}
        onRemove={handleRemoveOrphan}
      />

      <section className="space-y-8">
        {currentPurchases.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            No purchases to display.
          </div>
        ) : (
          currentPurchases.map((purchase) => (
            <div
              key={`${purchase.distributor.id}-${purchase.category}-${purchase.brand.id}`}
              className="space-y-4"
            >
              <PurchaseSection
                purchase={purchase}
                editable={editable}
                onCellValueChanged={handleCellValueChanged}
                onToggleRemove={handleToggleRemove}
              />
            </div>
          ))
        )}
      </section>

      {isAdmin && (
        <PurchaseAdminPanel
          paperId={paperId}
          token={data.purchasePaperUpdatedAt}
          status={data.workflow.status}
          editable={editable}
          disabled={hasUnsavedChanges || isWriting}
        />
      )}
    </div>
  );
}
