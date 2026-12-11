import { useMemo } from "react";
import { AgGridReact } from "ag-grid-react";
import type {
  CellValueChangedEvent,
  ColDef,
  ColGroupDef,
  ValueParserParams,
} from "ag-grid-community";

import type {
  CollectionRow,
  CollectionTotals,
  CollectionsColumn,
} from "../types/collections.types";

type CollectionsGridProps = {
  columns: CollectionsColumn[];
  rows: CollectionRow[];
  totals: CollectionTotals;

  canEditNight: boolean;
  canEditMorning: boolean;
  canEditAdmin: boolean;

  onCellValueChanged: (event: CellValueChangedEvent<CollectionRow>) => void;
};

export function CollectionsGrid({
  columns,
  rows,
  totals,
  canEditNight,
  canEditMorning,
  canEditAdmin,
  onCellValueChanged,
}: CollectionsGridProps) {
  const columnDefs = useMemo(
    () => buildColumnDefs(columns, canEditNight, canEditMorning, canEditAdmin),
    [columns, canEditNight, canEditMorning, canEditAdmin],
  );

  // CD-3.5: column totals are computed by the backend. Fields the caller may
  // not see (CD-3.8) are simply absent from `totals`.
  const totalsRow = useMemo(
    () =>
      [
        {
          clientName: `Total (${totals.totalClients} clients)`,
          ...totals,
        },
      ] as unknown as CollectionRow[],
    [totals],
  );

  return (
    <div className="w-full">
      <div className="ag-theme-quartz w-full">
        <AgGridReact<CollectionRow>
          rowData={rows}
          pinnedBottomRowData={totalsRow}
          columnDefs={columnDefs}
          domLayout="autoHeight"
          defaultColDef={{
            sortable: false,
            filter: false,
            resizable: true,
          }}
          onCellValueChanged={onCellValueChanged}
        />
      </div>
    </div>
  );
}

// An emptied cell is a blank amount, which the backend stores as 0 (CD-2.1).
// Anything non-numeric is kept as typed so the page can reject it instead of
// silently sending it as blank.
function parseAmount(params: ValueParserParams) {
  const raw = params.newValue;

  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return 0;
  }

  const parsed = Number(raw);

  return Number.isNaN(parsed) ? raw : parsed;
}

function buildColumnDefs(
  columns: CollectionsColumn[],
  canEditNight: boolean,
  canEditMorning: boolean,
  canEditAdmin: boolean,
): (ColDef<CollectionRow> | ColGroupDef<CollectionRow>)[] {
  return columns.map((column) => {
    if (column.children && column.children.length > 0) {
      return {
        headerName: column.headerName,
        children: buildColumnDefs(
          column.children,
          canEditNight,
          canEditMorning,
          canEditAdmin,
        ),
      };
    }

    const field = column.field;
    const editable = canEditField(
      field,
      canEditNight,
      canEditMorning,
      canEditAdmin,
    );

    return {
      headerName: column.headerName,
      field: field as keyof CollectionRow,
      editable,
      ...(editable ? { valueParser: parseAmount } : {}),
    };
  });
}

function canEditField(
  field: string | undefined,
  canEditNight: boolean,
  canEditMorning: boolean,
  canEditAdmin: boolean,
) {
  if (!field) {
    return false;
  }

  // CD-6.5: each phase owns its own columns.
  if (field === "officeCashCollection") {
    return canEditNight;
  }

  if (field === "cashCollection" || field === "chequeCollection") {
    return canEditMorning;
  }

  if (field === "onlineCollection" || field === "bankDeposit") {
    return canEditAdmin;
  }

  return false;
}
