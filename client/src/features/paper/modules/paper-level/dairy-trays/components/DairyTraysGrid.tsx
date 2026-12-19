import { useMemo } from "react";
import {
  AllCommunityModule,
  ModuleRegistry,
  themeQuartz,
  type CellValueChangedEvent,
  type ColDef,
  type EditableCallbackParams,
  type ValueParserParams,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";

import { toast } from "@/shared/components/ui/toast";

import type {
  DairyTrayColumn,
  DairyTrayRow,
  DairyTrayTotals,
  DeliverySession,
} from "../types/dairy-trays.types";

ModuleRegistry.registerModules([AllCommunityModule]);

type DairyTraysGridProps = {
  columns: DairyTrayColumn[];
  rows: DairyTrayRow[];
  totals: DairyTrayTotals;
  session: DeliverySession;
  editable: boolean;
  reconcileInactive?: boolean;
  onCellValueChanged?: (event: CellValueChangedEvent<DairyTrayRow>) => void;
};

const MAX_RETURNED_TRAYS = 2000;

function parseReturnedQty(params: ValueParserParams<DairyTrayRow>): number {
  const raw = params.newValue;

  // DT-4.6: clearing a cell means an explicit zero, never a blank return.
  if (raw === "" || raw === null || raw === undefined) {
    return 0;
  }

  const value = Number(raw);

  if (Number.isInteger(value) && value >= 0 && value <= MAX_RETURNED_TRAYS) {
    return value;
  }

  toast.add({
    title: "Invalid returned value",
    description: `Returned trays must be a whole number from 0 to ${MAX_RETURNED_TRAYS}.`,
    type: "error",
  });

  return Number(params.oldValue ?? 0);
}

function isReturnedColumn(node: DairyTrayColumn): boolean {
  return /^tray_\d+_returned$/.test(node.field ?? "");
}

function isNodeEditable(
  node: DairyTrayColumn,
  row: DairyTrayRow | undefined,
  editable: boolean,
  reconcileInactive: boolean,
): boolean {
  if (!editable || !isReturnedColumn(node)) {
    return false;
  }

  const inactiveTrayType = node.editable !== true;
  const inactiveVehicle = row?.readOnly === true;

  return reconcileInactive
    ? inactiveTrayType || inactiveVehicle
    : !inactiveTrayType && !inactiveVehicle;
}

function buildTotalsRow(
  totals: DairyTrayTotals,
  session: DeliverySession,
): DairyTrayRow {
  const row: DairyTrayRow = {
    vehicleId: 0,
    vehicleName: `Total (${totals.totalVehicles} vehicles)`,
    deliverySession: session,
    readOnly: true,
  };

  for (const [key, value] of Object.entries(totals)) {
    if (typeof value === "number") {
      continue;
    }

    row[`${key}_opening`] = value.opening;
    row[key] = value.trays;
    row[`${key}_returned`] = value.returned;
    row[`${key}_closing`] = value.closing;
  }

  return row;
}

function buildColumnDefs(
  nodes: DairyTrayColumn[],
  editable: boolean,
  reconcileInactive: boolean,
): ColDef<DairyTrayRow>[] {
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
      pinned: node.pinned as "left" | "right" | undefined,
      editable: (params: EditableCallbackParams<DairyTrayRow>) =>
        !params.node.rowPinned &&
        isNodeEditable(node, params.data, editable, reconcileInactive),
      valueParser: parseReturnedQty,
      type:
        node.field === "vehicleName" || node.field === "deliverySession"
          ? undefined
          : "numericColumn",
      minWidth:
        node.field === "vehicleName"
          ? 140
          : node.field === "deliverySession"
            ? 110
            : 90,
    };
  });
}

export function DairyTraysGrid({
  columns,
  rows,
  totals,
  session,
  editable,
  reconcileInactive = false,
  onCellValueChanged,
}: DairyTraysGridProps) {
  const columnDefs = useMemo<ColDef<DairyTrayRow>[]>(
    () => [
      ...buildColumnDefs(columns, editable, reconcileInactive),
      {
        headerName: "Session",
        field: "deliverySession",
        pinned: "left",
        editable: false,
        minWidth: 110,
      },
    ],
    [columns, editable, reconcileInactive],
  );

  const totalsRow = useMemo(
    () => [buildTotalsRow(totals, session)],
    [totals, session],
  );

  return (
    <div className="ag-theme-quartz h-full w-full">
      <div className="w-full">
        <AgGridReact<DairyTrayRow>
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
