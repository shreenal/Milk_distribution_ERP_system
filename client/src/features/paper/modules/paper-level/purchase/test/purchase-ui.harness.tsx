/**
 * Shared helpers for the Purchase UI scenario spec (same approach as orders-ui.harness.tsx).
 *
 * PurchaseAgGridStub replaces `ag-grid-react`. It receives the exact column definitions PurchaseGrid builds and, for every
 * product quantity column, renders (a) the real cellRenderer (the "x" remove button, the dash for a cell with no allocation)
 * and (b) one <input> when the column's `editable` callback says the cell is editable. Like AG Grid, a typed value goes
 * through the column's `valueParser` first (an invalid value is replaced by the old value and no change event is
 * emitted), then the row object is mutated and `onCellValueChanged` is called.
 *
 * Test ids: input `cell-<vehicleId>-<session>-<field>`, renderer `view-<vehicleId>-<session>-<field>`.
 */
import type { ComponentType } from "react";
import { AxiosError } from "axios";

// jsdom may not expose structuredClone (PurchasePage clones the grids).
if (typeof globalThis.structuredClone === "undefined") {
  (globalThis as { structuredClone?: unknown }).structuredClone = (
    v: unknown,
  ) => JSON.parse(JSON.stringify(v));
}

export const T0 = "2026-10-29T04:00:00.000Z";
export const T1 = "2026-10-29T04:05:00.000Z";

export type CellSpec = {
  vehicleId: number;
  session?: "NIGHT" | "MORNING";
  productId?: number;
  qty?: number;
  /** current allocation (echo source). null = no current allocation */
  allocId?: number | null;
  allocQty?: number | null;
  /** saved entry id; null / omitted = unsaved default */
  entryId?: number | null;
  rate?: number | null;
  stale?: boolean;
  /** true = the cell has no allocation and no entry (no meta at all) */
  noMeta?: boolean;
};

export type OrphanSpec = {
  entryId: number;
  vehicleName?: string;
  qty?: number;
};

export function purchaseResponse(
  o: {
    status?: string;
    editable?: boolean;
    token?: string | null;
    cells?: CellSpec[];
    orphans?: OrphanSpec[];
    noAllocations?: boolean;
    signedOffAt?: string | null;
    signOffRequired?: boolean;
    hasStaleRows?: boolean;
    hasCriticalShortfall?: boolean;
    morningAllocationPending?: boolean;
    hasPurchaseEntries?: boolean;
  } = {},
) {
  const status = o.status ?? "NIGHT_SUBMITTED";
  const cells = o.cells ?? [
    { vehicleId: 1, qty: 10, allocId: 11, allocQty: 10 },
  ];
  const productIds = [...new Set(cells.map((c) => c.productId ?? 1))];

  const rowMap = new Map<string, Record<string, unknown>>();
  for (const c of cells) {
    const session = c.session ?? "NIGHT";
    const key = `${c.vehicleId}|${session}`;
    const row =
      rowMap.get(key) ??
      ({
        vehicleId: c.vehicleId,
        vehicleName: `Veh ${c.vehicleId}`,
        deliverySession: session,
        estimatedTotalAmount: 0,
        persistedTotalAmount: 0,
      } as Record<string, unknown>);
    const f = `product_${c.productId ?? 1}`;
    const qty = c.qty ?? 0;
    const rate = c.rate === undefined ? 56 : c.rate;
    row[f] = qty;
    row[`${f}_rate`] = rate;
    row[`${f}_amount`] = rate === null ? null : qty * 12 * rate;
    if (c.stale !== undefined) row[`${f}_stale`] = c.stale;
    if (!c.noMeta) {
      const saved = c.entryId !== undefined && c.entryId !== null;
      row[`${f}_meta`] = {
        entryId: saved ? c.entryId : null,
        tracked: saved,
        rateType: saved ? "FROZEN" : "LIVE",
        rateStatus: "OK",
        rateIssue: null,
        sourceAllocationId: c.allocId === undefined ? null : c.allocId,
        sourceAllocatedQty: c.allocQty === undefined ? null : c.allocQty,
        snapshotAllocationId: null,
        snapshotAllocatedQty: null,
      };
    }
    rowMap.set(key, row);
  }

  const columns = [
    {
      headerName: "Brand",
      children: productIds.map((id) => ({
        headerName: `${id}L`,
        productId: id,
        children: [
          {
            headerName: "Quantity",
            field: `product_${id}`,
            productId: id,
            editable: true,
            children: [],
          },
          {
            headerName: "Rate",
            field: `product_${id}_rate`,
            productId: id,
            children: [],
          },
          {
            headerName: "Amount",
            field: `product_${id}_amount`,
            productId: id,
            children: [],
          },
        ],
      })),
    },
  ];

  const rows = [...rowMap.values()];
  const noAllocations = o.noAllocations ?? false;

  return {
    workflow: {
      status,
      editable:
        o.editable ?? (status === "NIGHT_SUBMITTED" || status === "REOPENED"),
    },
    taxExclusive: false,
    gstApplied: true,
    hasPurchaseEntries:
      o.hasPurchaseEntries ?? cells.some((c) => c.entryId != null),
    hasStaleRows: o.hasStaleRows ?? false,
    hasCriticalShortfall: o.hasCriticalShortfall ?? false,
    morningAllocationPending: o.morningAllocationPending ?? false,
    zeroAllocation: {
      noAllocations,
      signedOffAt: o.signedOffAt ?? null,
      signOffRequired: o.signOffRequired ?? noAllocations,
    },
    orphanedEntries: (o.orphans ?? []).map((x) => ({
      entryId: x.entryId,
      vehicleId: 9,
      vehicleName: x.vehicleName ?? "Veh 9",
      distributorId: 1,
      distributorName: "DistA",
      category: "MILK",
      productId: 1,
      productName: "BrandX 1L",
      deliverySession: "NIGHT",
      purchasedQty: x.qty ?? 3,
      purchaseRate: 56,
      purchaseAmount: (x.qty ?? 3) * 12 * 56,
    })),
    purchasePaperUpdatedAt: o.token === undefined ? T0 : o.token,
    totals: { estimatedTotalAmount: 0, persistedTotalAmount: 0 },
    purchases: noAllocations
      ? []
      : [
          {
            distributor: { id: 1, name: "DistA" },
            category: "MILK",
            brand: { id: 1, name: "BrandX" },
            columns,
            rows,
            totals: { estimatedTotalAmount: 0, persistedTotalAmount: 0 },
          },
        ],
  };
}

export const STALE_TEXT =
  "Purchase data has changed since you last loaded it. Please refresh and re-apply your changes before saving again.";
export const TIMEOUT_TEXT =
  "The request took too long and nothing was saved. Please retry.";
export const RETRY_TEXT =
  "Your request conflicted with another update and could not be completed. Please retry.";

/** An error shaped like what axios raises for the backend's error body (optionally with details[]). */
export function apiError(
  status: number,
  body: { message: string; details?: string[] },
) {
  return new AxiosError(body.message, "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    statusText: "",
    headers: {},
    config: {} as never,
    data: { statusCode: status, requestId: "req-test", ...body },
  });
}

// ---------------------------------------------------------------------------
// ag-grid-react stub
// ---------------------------------------------------------------------------
type Row = Record<string, unknown>;
type ColDef = {
  headerName?: string;
  field?: string;
  children?: ColDef[];
  editable?: unknown;
  valueParser?: (p: unknown) => unknown;
  cellRenderer?: ComponentType<Record<string, unknown>>;
};

const leaves = (defs: ColDef[]): ColDef[] =>
  defs.flatMap((d) => (d.children ? leaves(d.children) : [d]));
const QTY = /^product_\d+$/;

export function PurchaseAgGridStub({
  columnDefs,
  rowData = [],
  context,
  onCellValueChanged,
}: {
  columnDefs: ColDef[];
  rowData?: Row[];
  context?: unknown;
  onCellValueChanged?: (event: unknown) => void;
}) {
  const cols = leaves(columnDefs).filter((c) => c.field && QTY.test(c.field));

  const cell = (row: Row, col: ColDef) => {
    const field = col.field as string;
    const id = `${row.vehicleId}-${row.deliverySession}-${field}`;
    const Renderer = col.cellRenderer;
    const editable =
      typeof col.editable === "function"
        ? Boolean((col.editable as (p: unknown) => unknown)({ data: row }))
        : Boolean(col.editable);

    return (
      <div key={field}>
        {Renderer && (
          <span data-testid={`view-${id}`}>
            <Renderer
              value={row[field]}
              data={row}
              colDef={{ field }}
              context={context}
            />
          </span>
        )}
        {editable && (
          <input
            data-testid={`cell-${id}`}
            value={String(row[field] ?? "")}
            onChange={(e) => {
              const oldValue = row[field];
              const parsed = col.valueParser
                ? col.valueParser({
                    newValue: e.target.value,
                    oldValue,
                    data: row,
                    colDef: { field },
                  })
                : e.target.value;
              if (parsed === oldValue) return;
              row[field] = parsed;
              onCellValueChanged?.({
                data: row,
                colDef: { field },
                newValue: parsed,
              });
            }}
          />
        )}
      </div>
    );
  };

  return (
    <div data-testid="grid">
      {rowData.map((row) => (
        <div
          key={`${row.vehicleId}-${row.deliverySession}`}
          data-testid={`row-${row.vehicleId}-${row.deliverySession}`}
        >
          {cols.map((c) => cell(row, c))}
        </div>
      ))}
    </div>
  );
}
