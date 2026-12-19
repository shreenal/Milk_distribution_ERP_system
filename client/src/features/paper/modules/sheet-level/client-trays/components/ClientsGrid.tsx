import { useMemo } from "react";
import {
  AllCommunityModule,
  ModuleRegistry,
  themeQuartz,
  type CellValueChangedEvent,
  type ColDef,
  type EditableCallbackParams,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";

import type {
  ClientTrayColumnNode,
  ClientTrayRow,
  ClientTrayTotals,
} from "../types/client-trays.types";

ModuleRegistry.registerModules([AllCommunityModule]);

type ClientsGridProps = {
  columns: ClientTrayColumnNode[];
  rows: ClientTrayRow[];
  // Server-calculated totals (CT-3.6), shown as a pinned bottom row.
  totals?: ClientTrayTotals;
  editable: boolean;
  // ADMIN reconciliation: only the Returned cells of inactive tray types
  // (read-only in the normal view) are editable.
  reconcileInactive?: boolean;
  onCellValueChanged?: (event: CellValueChangedEvent<ClientTrayRow>) => void;
};

function isNodeEditable(
  node: ClientTrayColumnNode,
  editable: boolean,
  reconcileInactive: boolean,
): boolean {
  if (!editable) {
    return false;
  }

  if (!reconcileInactive) {
    return node.editable === true;
  }

  return (
    node.editable === false && /^tray_\d+_returned$/.test(node.field ?? "")
  );
}

function buildTotalsRow(totals: ClientTrayTotals): ClientTrayRow {
  const row: ClientTrayRow = {
    clientId: 0,
    clientName: `Total (${totals.totalClients} clients)`,
  };

  for (const [key, value] of Object.entries(totals)) {
    if (typeof value === "number") {
      continue;
    }

    row[`${key}_opening`] = value.opening;
    row[key] = value.taken;
    row[`${key}_returned`] = value.returned;
    row[`${key}_closing`] = value.closing;
  }

  return row;
}

function buildColumnDefs(
  nodes: ClientTrayColumnNode[],
  editable: boolean,
  reconcileInactive: boolean,
): ColDef<ClientTrayRow>[] {
  return nodes.map((node) => {
    if (node.children && node.children.length > 0) {
      return {
        headerName: node.headerName,
        children: buildColumnDefs(node.children, editable, reconcileInactive),
      };
    }

    return {
      headerName: node.headerName,
      field: node.field,
      editable: (params: EditableCallbackParams<ClientTrayRow>) =>
        !params.node.rowPinned &&
        isNodeEditable(node, editable, reconcileInactive),
      pinned: node.pinned === "left" ? "left" : undefined,
      type: "numericColumn",
      minWidth: 90,
    };
  });
}

export function ClientsGrid({
  columns,
  rows,
  totals,
  editable,
  reconcileInactive = false,
  onCellValueChanged,
}: ClientsGridProps) {
  const columnDefs = useMemo<ColDef<ClientTrayRow>[]>(
    () => buildColumnDefs(columns, editable, reconcileInactive),
    [columns, editable, reconcileInactive],
  );

  const totalsRow = useMemo(
    () => (totals ? [buildTotalsRow(totals)] : undefined),
    [totals],
  );

  return (
    <div className="ag-theme-quartz h-full w-full">
      <div className="w-full">
        <AgGridReact<ClientTrayRow>
          theme={themeQuartz}
          rowData={rows}
          pinnedBottomRowData={totalsRow}
          columnDefs={columnDefs}
          domLayout="autoHeight"
          defaultColDef={{
            resizable: true,
            sortable: false,
            filter: false,
          }}
          singleClickEdit
          stopEditingWhenCellsLoseFocus
          suppressMovableColumns
          onCellValueChanged={onCellValueChanged}
        />
      </div>
    </div>
  );
}
