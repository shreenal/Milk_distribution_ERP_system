import { useMemo } from "react";
import { AgGridReact } from "ag-grid-react";
import type {
  CellValueChangedEvent,
  ColDef,
  ColGroupDef,
  ValueParserParams,
} from "ag-grid-community";

import type {
  VehicleAllocationColumn,
  VehicleAllocationRow,
} from "../types/vehicle-allocation.types";

// VA-4.1: a number from 0 to 10,000 with at most 2 decimal places.
const MAX_ALLOCATED_QTY = 10000;

// Blank means 0 (the cell is cleared). Anything the backend would reject
// (non-numeric, negative, too large, more than 2 decimals) keeps the old value.
function parseAllocatedQty(
  params: ValueParserParams<VehicleAllocationRow>,
): number {
  const raw = params.newValue;

  if (raw === "" || raw === null || raw === undefined) {
    return 0;
  }

  const value = Number(raw);
  const cents = value * 100;

  const isValid =
    Number.isFinite(value) &&
    value >= 0 &&
    value <= MAX_ALLOCATED_QTY &&
    Math.abs(cents - Math.round(cents)) < 1e-9;

  return isValid ? value : (params.oldValue as number);
}

type VehicleAllocationGridProps = {
  columns: VehicleAllocationColumn[];
  rows: VehicleAllocationRow[];
  totals: Record<string, number>;
  editable: boolean;

  onCellValueChanged: (
    event: CellValueChangedEvent<VehicleAllocationRow>,
  ) => void;
};

export function VehicleAllocationGrid({
  columns,
  rows,
  totals,
  editable,
  onCellValueChanged,
}: VehicleAllocationGridProps) {
  const columnDefs = useMemo<
    (ColDef<VehicleAllocationRow> | ColGroupDef<VehicleAllocationRow>)[]
  >(() => buildColumnDefs(columns, editable), [columns, editable]);

  const totalRow = useMemo(
    () => ({
      vehicleName: "Required Total",
      ...totals,
    }),
    [totals],
  );

  return (
    <div className="w-full overflow-x-auto">
      <div className="ag-theme-quartz w-full">
        <AgGridReact<VehicleAllocationRow>
          rowData={rows}
          pinnedBottomRowData={[totalRow]}
          columnDefs={columnDefs}
          domLayout="autoHeight"
          headerHeight={30}
          rowHeight={36}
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

function buildColumnDefs(
  columns: VehicleAllocationColumn[],
  editable: boolean,
): (ColDef<VehicleAllocationRow> | ColGroupDef<VehicleAllocationRow>)[] {
  return [
    {
      headerName: "Vehicle",
      field: "vehicleName",
      editable: false,
      width: 110,
      minWidth: 110,
      pinned: "left",
    },

    ...buildProductColumnDefs(columns, editable),
  ];
}

function buildProductColumnDefs(
  columns: VehicleAllocationColumn[],
  editable: boolean,
): (ColDef<VehicleAllocationRow> | ColGroupDef<VehicleAllocationRow>)[] {
  return columns.map((column) => {
    if (column.children && column.children.length > 0) {
      return {
        headerName: column.headerName,
        children: buildProductColumnDefs(column.children, editable),
      };
    }

    return {
      headerName: column.headerName,
      field: column.field,
      editable: (params) =>
        !params.node?.rowPinned && editable && column.editable === true,
      valueParser: parseAllocatedQty,
      type: "numericColumn",
      width: 60,
      minWidth: 90,
    };
  });
}
