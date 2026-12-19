/**
 * Shared helpers for the Orders UI scenario specs.
 *
 * AgGridStub replaces `ag-grid-react` (AG Grid does not render usefully in jsdom). It receives the exact
 * column definitions OrdersGrid builds and renders one <input> per EDITABLE cell and one <span> per
 * read-only cell, by evaluating each column's `editable` callback the way AG Grid would. That keeps the
 * real logic under test (which cells are editable, the remove-product header) without a real grid.
 */
import type { ComponentType } from "react";
import { AxiosError } from "axios";

import type {
  AvailableOrderProduct,
  OrdersColumn,
  OrdersResponse,
  OrdersRow,
} from "../types/orders.types";

export const T0 = "2026-10-29T04:00:00.000Z";
export const T1 = "2026-10-29T04:05:00.000Z";
export const T2 = "2026-10-29T04:10:00.000Z";

export const leaf = (productId: number, editable = true): OrdersColumn => ({
  headerName: `${productId}L`,
  field: `product_${productId}`,
  productId,
  editable,
  children: [],
});

export type RowSpec = {
  clientId: number;
  clientName?: string;
  /** productId -> quantity. A product that is absent has NO line for this client. */
  qty?: Record<number, number>;
};

export function sheetResponse(o: {
  status?: string;
  editable?: boolean;
  token?: string | null;
  milkProducts?: number[];
  rows?: RowSpec[];
  morningSavedAt?: string | null;
}): OrdersResponse {
  const status = o.status ?? "DRAFT";
  const rows: OrdersRow[] = (o.rows ?? [{ clientId: 10, qty: { 1: 2 } }]).map(
    (r) => ({
      clientId: r.clientId,
      clientName: r.clientName ?? `Client ${r.clientId}`,
      billAmount: 0,
      ...Object.fromEntries(
        Object.entries(r.qty ?? {}).map(([productId, q]) => [
          `product_${productId}`,
          q,
        ]),
      ),
    }),
  );
  const milkProducts = o.milkProducts ?? [1];
  const columns: OrdersColumn[] = milkProducts.length
    ? [{ headerName: "Brand", children: milkProducts.map((id) => leaf(id)) }]
    : [];

  return {
    sheet: {
      id: 1,
      order_paper_id: 1,
      group_id: 1,
      order_morning_entry_saved_at: o.morningSavedAt ?? null,
      order_items_updated_at: o.token ?? T0,
      order_paper: { status },
    },
    workflow: { status, editable: o.editable ?? true },
    itemsUpdatedAt: o.token === undefined ? T0 : o.token,
    milkGrid: {
      columns,
      rows,
      totals: { totalClients: rows.length, totalBillAmount: 0 },
    },
    nonMilkGrid: {
      columns: [],
      rows: [],
      totals: { totalClients: 0, totalBillAmount: 0 },
    },
  } as unknown as OrdersResponse;
}

export const availableProduct = (
  id: number,
  code = `P${id}`,
): AvailableOrderProduct =>
  ({
    id,
    name: code,
    code,
    hsn_code: null,
    packaging_size: "1",
    packaging_unit: "L",
    is_active: true,
    show_by_default: false,
  }) as unknown as AvailableOrderProduct;

/** An error shaped like what axios raises for the backend's error body. */
export function apiError(status: number, message: string) {
  return new AxiosError(message, "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    statusText: "",
    headers: {},
    config: {} as never,
    data: { statusCode: status, message, requestId: "req-test" },
  });
}

// ---------------------------------------------------------------------------
// ag-grid-react stub
// ---------------------------------------------------------------------------
type ColDef = {
  headerName?: string;
  field?: string;
  children?: ColDef[];
  editable?: unknown;
  headerComponent?: ComponentType<Record<string, unknown>>;
  headerComponentParams?: Record<string, unknown>;
};

const leaves = (defs: ColDef[]): ColDef[] =>
  defs.flatMap((d) => (d.children ? leaves(d.children) : [d]));

const isEditable = (col: ColDef, row: OrdersRow, rowPinned: "bottom" | null) =>
  typeof col.editable === "function"
    ? Boolean(
        (col.editable as (p: unknown) => unknown)({
          node: { rowPinned },
          data: row,
        }),
      )
    : Boolean(col.editable);

type StubProps = {
  columnDefs: ColDef[];
  rowData?: OrdersRow[];
  pinnedBottomRowData?: OrdersRow[];
  onCellValueChanged?: (event: unknown) => void;
};

export function AgGridStub({
  columnDefs,
  rowData = [],
  pinnedBottomRowData = [],
  onCellValueChanged,
}: StubProps) {
  const cols = leaves(columnDefs);

  const cell = (row: OrdersRow, col: ColDef, rowPinned: "bottom" | null) => {
    const field = col.field as string;
    const value = row[field];
    const testId = `cell-${row.clientId}-${field}`;
    const text = value === undefined ? "" : String(value);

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
      <div data-testid="grid-headers">
        {cols.map((col) => {
          const Header = col.headerComponent;
          return Header ? (
            <Header
              key={col.field ?? col.headerName}
              displayName={col.headerName}
              {...(col.headerComponentParams ?? {})}
            />
          ) : (
            <span key={col.field ?? col.headerName}>{col.headerName}</span>
          );
        })}
      </div>
      {rowData.map((row) => (
        <div key={row.clientId} data-testid={`row-${row.clientId}`}>
          {cols.filter((c) => c.field).map((c) => cell(row, c, null))}
        </div>
      ))}
      {pinnedBottomRowData.map((row) => (
        <div key={`pinned-${row.clientId}`} data-testid="row-total">
          {cols.filter((c) => c.field).map((c) => cell(row, c, "bottom"))}
        </div>
      ))}
    </div>
  );
}
