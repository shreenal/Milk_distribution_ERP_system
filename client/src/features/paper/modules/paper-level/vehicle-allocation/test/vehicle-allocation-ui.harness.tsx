/**
 * Shared helpers for the Vehicle Allocation UI scenario spec (same approach as orders-ui.harness.tsx).
 *
 * VaAgGridStub replaces `ag-grid-react`. It receives the exact column definitions VehicleAllocationGrid builds and
 * renders one <input> per EDITABLE cell and one <span> per read-only cell, evaluating each column's `editable`
 * callback the way AG Grid would (including `node.rowPinned` for the totals row).
 * Test ids: `cell-<vehicleId>-<field>`, totals row: `cell-total-<field>`.
 */
import { AxiosError } from "axios";

export const T0 = "2026-10-29T04:00:00.000Z";
export const T1 = "2026-10-29T04:05:00.000Z";

export function vaResponse(
  o: {
    editable?: boolean;
    status?: string;
    token?: string | null;
    /** vehicleId -> allocated quantity of product 1 */
    cells?: Record<number, number>;
    stale?: unknown[];
    anomalies?: unknown[];
    lines?: unknown[];
    ready?: boolean;
  } = {},
) {
  const cells = o.cells ?? { 1: 5, 2: 0, 3: 0 };
  const rows = Object.entries(cells).map(([id, q]) => ({
    vehicleId: Number(id),
    vehicleName: `Veh ${id}`,
    product_1: q,
  }));

  return {
    workflow: { status: o.status ?? "DRAFT", editable: o.editable ?? true },
    allocations: [
      {
        distributor: { id: 1, name: "DistA" },
        category: "MILK",
        brand: { id: 1, name: "BrandX" },
        columns: [
          {
            headerName: "Brand",
            children: [
              {
                headerName: "1L",
                field: "product_1",
                editable: true,
                children: [],
              },
            ],
          },
        ],
        rows,
        totals: { product_1: 10 },
      },
    ],
    groupSummaries: {},
    vehicleAllocationPaperUpdatedAt: o.token === undefined ? T0 : o.token,
    completion: {
      isComplete: !(o.lines && o.lines.length),
      lines: o.lines ?? [],
    },
    staleAllocations: o.stale ?? [],
    anomalies: o.anomalies ?? [],
    submission: {
      ready: o.ready ?? true,
      coverageComplete: true,
      hasUnresolvedAnomalies: Boolean(o.stale?.length || o.anomalies?.length),
      hasDistributorConflict: false,
    },
  };
}

export const invalidRow = {
  kind: "INVALID",
  reason: "VEHICLE_INACTIVE",
  message: "Veh 9 / DistA (MILK) / BrandX 1L: the vehicle is no longer active.",
  vehicleId: 9,
  vehicleName: "Veh 9",
  distributorId: 1,
  distributorName: "DistA",
  category: "MILK",
  productId: 1,
  productName: "BrandX 1L",
  allocatedQty: 2,
};

/** An error shaped like what axios raises for the backend's error body. */
export function apiError(status: number, data: Record<string, unknown>) {
  return new AxiosError(
    String(data.message ?? "error"),
    "ERR_BAD_REQUEST",
    undefined,
    undefined,
    {
      status,
      statusText: "",
      headers: {},
      config: {} as never,
      data: { statusCode: status, requestId: "req-test", ...data },
    },
  );
}

type ColDef = {
  headerName?: string;
  field?: string;
  children?: ColDef[];
  editable?: unknown;
};
type Row = Record<string, unknown>;

const leaves = (defs: ColDef[]): ColDef[] =>
  defs.flatMap((d) => (d.children ? leaves(d.children) : [d]));

const isEditable = (col: ColDef, row: Row, rowPinned: "bottom" | null) =>
  typeof col.editable === "function"
    ? Boolean(
        (col.editable as (p: unknown) => unknown)({
          node: { rowPinned },
          data: row,
        }),
      )
    : Boolean(col.editable);

export function VaAgGridStub({
  columnDefs,
  rowData = [],
  pinnedBottomRowData = [],
  onCellValueChanged,
}: {
  columnDefs: ColDef[];
  rowData?: Row[];
  pinnedBottomRowData?: Row[];
  onCellValueChanged?: (event: unknown) => void;
}) {
  const cols = leaves(columnDefs).filter((c) => c.field);

  const cell = (
    row: Row,
    col: ColDef,
    id: string,
    rowPinned: "bottom" | null,
  ) => {
    const field = col.field as string;
    const text = row[field] === undefined ? "" : String(row[field]);
    const testId = `cell-${id}-${field}`;

    if (isEditable(col, row, rowPinned)) {
      return (
        <input
          key={field}
          data-testid={testId}
          value={text}
          onChange={(e) =>
            onCellValueChanged?.({
              data: row,
              colDef: { field },
              newValue: e.target.value,
            })
          }
        />
      );
    }

    return (
      <span key={field} data-testid={testId}>
        {text}
      </span>
    );
  };

  return (
    <div data-testid="grid">
      {rowData.map((row) => (
        <div key={String(row.vehicleId)} data-testid={`row-${row.vehicleId}`}>
          {cols.map((c) => cell(row, c, String(row.vehicleId), null))}
        </div>
      ))}
      {pinnedBottomRowData.map((row) => (
        <div key="total" data-testid="row-total">
          {cols.map((c) => cell(row, c, "total", "bottom"))}
        </div>
      ))}
    </div>
  );
}
