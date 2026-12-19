import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { CellValueChangedEvent } from "ag-grid-community";

import { usePaperContext } from "@/features/paper/context";
import { extractErrorMessage } from "@/features/paper/utils/error";
import { useAuthStore } from "@/features/auth/store/authStore";
import { toast } from "@/shared/components/ui/toast";

import { ClientsGrid, ClientTraysToolbar } from "../components";
import { ClientTraysAdminPanel } from "../components/ClientTraysAdminPanel";

import { useClientTrays } from "../queries/useClientTrays";
import { useSaveClientTrays } from "../mutations/useSaveClientTrays";
import { isReloadConflict } from "../utils/save-conflict";

import type {
  ClientTrayCategory,
  ClientTrayColumnNode,
  ClientTrayRow,
  SaveTrayReturnEntry,
} from "../types/client-trays.types";

// Milk and non-milk are separate ledgers, so the same client appears in both
// grids and its edits must be kept apart.
function editKey(category: ClientTrayCategory, clientId: number) {
  return `${category}:${clientId}`;
}

// CT-4.1: the most one ledger row can return.
const MAX_RETURNED_TRAYS = 2000;

// CT-4.8: a blank cell is 0 (CT-4.6); anything else must be a whole number
// from 0 to 2000. Returns null for a value the server would reject.
function toReturned(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  const returned = Number(value);

  return Number.isInteger(returned) &&
    returned >= 0 &&
    returned <= MAX_RETURNED_TRAYS
    ? returned
    : null;
}

function findColumn(
  columns: ClientTrayColumnNode[],
  field: string,
): ClientTrayColumnNode | undefined {
  for (const column of columns) {
    if (column.field === field) {
      return column;
    }
    if (column.children) {
      const found = findColumn(column.children, field);
      if (found) {
        return found;
      }
    }
  }
  return undefined;
}

// Remounted per sheet, so unsaved edits (and the reconcile mode) never carry
// over to another sheet.
export default function ClientTraysPage() {
  const { selectedSheetId } = usePaperContext();

  return <ClientTraysContent key={selectedSheetId} />;
}

function ClientTraysContent() {
  const { selectedSheetId } = usePaperContext();
  const queryClient = useQueryClient();
  const isAdmin = useAuthStore((state) => state.user?.role === "ADMIN");

  const { data, isLoading, error } = useClientTrays(selectedSheetId);

  const { saveTrayEntries } = useSaveClientTrays();

  // G3: only edited cells are sent to the server.
  const [editedCells, setEditedCells] = useState<Record<string, unknown>>({});

  const [reconcileInactive, setReconcileInactive] = useState(false);

  if (selectedSheetId === null) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <p className="text-sm text-muted-foreground">No sheet selected.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading client trays...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <p className="whitespace-pre-line text-sm text-destructive">
          {extractErrorMessage(error, "Failed to load client trays.")}
        </p>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const sheetId = selectedSheetId;
  const trayData = data;

  const isSaving = saveTrayEntries.isPending;

  function handleCellValueChanged(
    category: ClientTrayCategory,
    event: CellValueChangedEvent<ClientTrayRow>,
  ) {
    const row = event.data;
    const field = event.colDef.field;

    if (!row || !field || !/^tray_\d+_returned$/.test(field)) {
      return;
    }

    setEditedCells((current) => ({
      ...current,
      [`${editKey(category, row.clientId)}:${field}`]: event.newValue,
    }));
  }

  function handleReconcileInactiveChange(value: boolean) {
    // Edits belong to one mode. Drop them and reload, since the grid has
    // already changed the displayed row objects.
    setEditedCells({});
    setReconcileInactive(value);

    void queryClient.invalidateQueries({
      queryKey: ["client-trays", "sheet", sheetId],
    });
  }

  function handleSave() {
    if (!trayData.workflow.editable) {
      return;
    }

    const entries: SaveTrayReturnEntry[] = [];
    const problems: string[] = [];

    const grids: [ClientTrayCategory, typeof trayData.milkTrayGrid][] = [
      ["MILK", trayData.milkTrayGrid],
      ["NON_MILK", trayData.nonMilkTrayGrid],
    ];

    for (const [category, grid] of grids) {
      for (const [cellKey, value] of Object.entries(editedCells)) {
        const [cellCategory, clientIdText, field] = cellKey.split(":");
        if (cellCategory !== category) {
          continue;
        }
        const clientId = Number(clientIdText);
        const match = field?.match(/^tray_(\d+)_returned$/);
        if (!match) {
          continue;
        }
        const row = grid.rows.find((r) => r.clientId === clientId);
        if (!row) {
          continue;
        }
        const column = findColumn(grid.columns, field);
        if (!column) {
          continue;
        }
        // Normal save: active tray types only. Reconciliation: inactive only.
        const isInactive = column.editable !== true;
        if (isInactive !== reconcileInactive) {
          continue;
        }
        const returned = toReturned(value);
        if (returned === null) {
          problems.push(
            `${row.clientName}: returned trays must be a whole number from 0 to ${MAX_RETURNED_TRAYS}`,
          );
          continue;
        }
        entries.push({
          clientId,
          trayTypeId: Number(match[1]),
          category,
          returned,
        });
      }
    }

    // CT-4.8: nothing is sent while any value would be rejected.
    if (problems.length > 0) {
      toast.add({
        title: "Invalid returned quantity",
        description: [...new Set(problems)].join("; "),
        type: "error",
      });

      return;
    }

    // The backend requires at least one entry (CT-4.3). Say so instead of
    // doing nothing.
    if (entries.length === 0) {
      toast.add({
        title: "Nothing to save",
        description: "There are no returned-tray cells to save on this sheet.",
        type: "error",
      });

      return;
    }

    saveTrayEntries.mutate(
      {
        sheetId,
        entries,
        expectedUpdatedAt: trayData.sheet.client_trays_updated_at,
        reconcileInactive,
      },
      {
        onSuccess: () => {
          setEditedCells({});
        },
        onError: (saveError) => {
          // CT-9.7: the sheet is reloaded only when it changed under the
          // user, so edits made against the old data must be re-applied. A
          // timeout or a return discrepancy keeps the edits.
          if (isReloadConflict(saveError)) {
            setEditedCells({});
          }
        },
      },
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ClientTraysToolbar
        isSaving={isSaving}
        disabled={!trayData.workflow.editable}
        reconcileInactive={reconcileInactive}
        onSave={handleSave}
      />

      {!trayData.workflow.editable && (
        <p className="text-sm text-muted-foreground">
          Returns can be edited only while the paper is Night Submitted or
          Reopened (current status: {trayData.workflow.status}).
        </p>
      )}

      {isAdmin && (
        <ClientTraysAdminPanel
          reconcileInactive={reconcileInactive}
          canReconcile={trayData.workflow.editable}
          onReconcileInactiveChange={handleReconcileInactiveChange}
        />
      )}

      <section className="w-full">
        <ClientsGrid
          columns={trayData.milkTrayGrid.columns}
          rows={trayData.milkTrayGrid.rows}
          totals={trayData.milkTrayGrid.totals}
          editable={trayData.workflow.editable}
          reconcileInactive={reconcileInactive}
          onCellValueChanged={(event) => handleCellValueChanged("MILK", event)}
        />
      </section>

      <section className="w-full">
        <ClientsGrid
          columns={trayData.nonMilkTrayGrid.columns}
          rows={trayData.nonMilkTrayGrid.rows}
          totals={trayData.nonMilkTrayGrid.totals}
          editable={trayData.workflow.editable}
          reconcileInactive={reconcileInactive}
          onCellValueChanged={(event) =>
            handleCellValueChanged("NON_MILK", event)
          }
        />
      </section>
    </div>
  );
}
