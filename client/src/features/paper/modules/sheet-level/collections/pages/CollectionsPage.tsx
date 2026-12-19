import { useState } from "react";
import type { CellValueChangedEvent } from "ag-grid-community";

import { usePaperContext } from "@/features/paper/context";
import { useAuthStore } from "@/features/auth/store/authStore";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

import { CollectionsGrid, CollectionsToolbar } from "../components";

import { useCollections } from "../queries/useCollections";

import {
  useSaveAdminCollections,
  useSaveMorningCollections,
  useSaveNightCollections,
} from "../mutations/useSaveCollections";

import type {
  CollectionCategory,
  CollectionRow,
} from "../types/collections.types";

type AmountField =
  | "officeCashCollection"
  | "cashCollection"
  | "chequeCollection"
  | "onlineCollection"
  | "bankDeposit";

// A client can have a row in BOTH categories on one sheet (CD-0), so edits
// are keyed by category as well as client.
const editKey = (category: CollectionCategory, clientId: number) =>
  `${category}:${clientId}`;

// CD-2.1: blank = 0. Anything that is not a finite number is invalid (null).
function readAmount(row: CollectionRow, field: AmountField): number | null {
  const raw: unknown = row[field];

  if (raw === null || raw === undefined || raw === "") {
    return 0;
  }

  const value = Number(raw);

  return Number.isFinite(value) ? value : null;
}

// CD-6.1: partial saves. Only rows the user edited are sent; clients not in
// the request are never touched by the backend.
function collectEntries<TField extends AmountField>(
  category: CollectionCategory,
  rows: CollectionRow[],
  edited: Record<string, CollectionRow>,
  fields: TField[],
) {
  const entries: ({ clientId: number } & Record<TField, number>)[] = [];
  const invalidClients: string[] = [];

  for (const row of rows) {
    const editedRow = edited[editKey(category, row.clientId)];

    if (!editedRow) {
      continue;
    }

    const amounts = {} as Record<TField, number>;
    let valid = true;

    for (const field of fields) {
      const value = readAmount(editedRow, field);

      if (value === null) {
        valid = false;
        break;
      }

      amounts[field] = value;
    }

    if (valid) {
      entries.push({ clientId: editedRow.clientId, ...amounts });
    } else {
      invalidClients.push(editedRow.clientName);
    }
  }

  return { entries, invalidClients };
}

// The editor is mounted under the sheet id, so edits belong to one sheet
// without an effect that resets them after the fact.
export default function CollectionsPage() {
  const { selectedSheetId } = usePaperContext();

  return <CollectionsSheet key={selectedSheetId ?? "none"} />;
}

function CollectionsSheet() {
  const { selectedSheetId } = usePaperContext();
  const isAdmin = useAuthStore((state) => state.user?.role === "ADMIN");

  const { data, isLoading, error } = useCollections(selectedSheetId);

  const saveNight = useSaveNightCollections();
  const saveMorning = useSaveMorningCollections();
  const saveAdmin = useSaveAdminCollections();

  const [editedRows, setEditedRows] = useState<Record<string, CollectionRow>>(
    {},
  );

  // Edits belong to one sheet; never carry them over to another.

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
        <p className="text-sm text-muted-foreground">Loading collections...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <p className="text-sm text-destructive">
          {getApiErrorMessage(error, "Failed to load collections.")}
        </p>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const sheetId = selectedSheetId;
  const collectionData = data;
  const permissions = data.workflow.permissions;

  function handleCellValueChanged(
    category: CollectionCategory,
    event: CellValueChangedEvent<CollectionRow>,
  ) {
    const row = event.data;

    if (!row) {
      return;
    }

    setEditedRows((current) => ({
      ...current,
      [editKey(category, row.clientId)]: { ...row },
    }));
  }

  function rejectInvalid(invalidClients: string[]) {
    toast.add({
      title: "Invalid amount",
      description: `Enter a number for: ${invalidClients.join(", ")}`,
      type: "error",
    });
  }

  // The grid is reloaded after every save (success or failure), so the
  // unsaved edits no longer match what is on screen.
  const clearEdits = () => setEditedRows({});

  function handleSaveNight() {
    if (!permissions.canEditNightCollections) {
      return;
    }

    const fields = ["officeCashCollection"] as const;
    const milk = collectEntries(
      "MILK",
      collectionData.milkCollectionGrid.rows,
      editedRows,
      [...fields],
    );
    const nonMilk = collectEntries(
      "NON_MILK",
      collectionData.nonMilkCollectionGrid.rows,
      editedRows,
      [...fields],
    );

    const invalid = [...milk.invalidClients, ...nonMilk.invalidClients];
    if (invalid.length > 0) {
      rejectInvalid(invalid);
      return;
    }

    saveNight.mutate(
      {
        sheetId,
        expectedUpdatedAt: collectionData.collectionsUpdatedAt,
        milkEntries: milk.entries,
        nonMilkEntries: nonMilk.entries,
      },
      { onSettled: clearEdits },
    );
  }

  function handleSaveMorning() {
    if (!permissions.canEditMorningCollections) {
      return;
    }

    const fields: ("cashCollection" | "chequeCollection")[] = [
      "cashCollection",
      "chequeCollection",
    ];
    const milk = collectEntries(
      "MILK",
      collectionData.milkCollectionGrid.rows,
      editedRows,
      fields,
    );
    const nonMilk = collectEntries(
      "NON_MILK",
      collectionData.nonMilkCollectionGrid.rows,
      editedRows,
      fields,
    );

    const invalid = [...milk.invalidClients, ...nonMilk.invalidClients];
    if (invalid.length > 0) {
      rejectInvalid(invalid);
      return;
    }

    saveMorning.mutate(
      {
        sheetId,
        expectedUpdatedAt: collectionData.collectionsUpdatedAt,
        milkEntries: milk.entries,
        nonMilkEntries: nonMilk.entries,
      },
      { onSettled: clearEdits },
    );
  }

  function handleSaveAdmin() {
    if (!isAdmin || !permissions.canEditAdminCollections) {
      return;
    }

    const fields: ("onlineCollection" | "bankDeposit")[] = [
      "onlineCollection",
      "bankDeposit",
    ];
    const milk = collectEntries(
      "MILK",
      collectionData.milkCollectionGrid.rows,
      editedRows,
      fields,
    );
    const nonMilk = collectEntries(
      "NON_MILK",
      collectionData.nonMilkCollectionGrid.rows,
      editedRows,
      fields,
    );

    const invalid = [...milk.invalidClients, ...nonMilk.invalidClients];
    if (invalid.length > 0) {
      rejectInvalid(invalid);
      return;
    }

    saveAdmin.mutate(
      {
        sheetId,
        expectedUpdatedAt: collectionData.collectionsUpdatedAt,
        milkEntries: milk.entries,
        nonMilkEntries: nonMilk.entries,
      },
      { onSettled: clearEdits },
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <CollectionsToolbar
        isSavingNight={saveNight.isPending}
        isSavingMorning={saveMorning.isPending}
        isSavingAdmin={saveAdmin.isPending}
        canSaveNight={permissions.canEditNightCollections}
        canSaveMorning={permissions.canEditMorningCollections}
        canSaveAdmin={permissions.canEditAdminCollections}
        showAdminSave={isAdmin}
        onSaveNight={handleSaveNight}
        onSaveMorning={handleSaveMorning}
        onSaveAdmin={handleSaveAdmin}
      />

      <section className="w-full">
        <CollectionsGrid
          columns={data.milkCollectionGrid.columns}
          rows={data.milkCollectionGrid.rows}
          totals={data.milkCollectionGrid.totals}
          canEditNight={permissions.canEditNightCollections}
          canEditMorning={permissions.canEditMorningCollections}
          canEditAdmin={permissions.canEditAdminCollections}
          onCellValueChanged={(event) => handleCellValueChanged("MILK", event)}
        />
      </section>

      <section className="w-full">
        <CollectionsGrid
          columns={data.nonMilkCollectionGrid.columns}
          rows={data.nonMilkCollectionGrid.rows}
          totals={data.nonMilkCollectionGrid.totals}
          canEditNight={permissions.canEditNightCollections}
          canEditMorning={permissions.canEditMorningCollections}
          canEditAdmin={permissions.canEditAdminCollections}
          onCellValueChanged={(event) =>
            handleCellValueChanged("NON_MILK", event)
          }
        />
      </section>
    </div>
  );
}
