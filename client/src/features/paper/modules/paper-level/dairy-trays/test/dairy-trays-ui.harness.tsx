/**
 * Shared helpers for the Dairy Trays UI scenario spec (same approach as purchase-ui.harness.tsx).
 *
 * DairyAgGridStub replaces `ag-grid-react`. It receives the exact column definitions DairyTraysGrid builds and, for every
 * "Returned" column, renders the stored value (`view-...`) and one <input> (`cell-...`) when the column's `editable`
 * callback says the cell is editable. A typed value goes through the column's `valueParser` first (an invalid value is
 * replaced by the old value and no change event is emitted), then the row object is mutated and `onCellValueChanged`
 * is called, as AG Grid does.
 *
 * Test ids: input `cell-<vehicleId>-<session>-<field>`, value `view-<vehicleId>-<session>-<field>`,
 * row `row-<vehicleId>-<session>`, totals row `total-<session>`, header names `headers-<session>`.
 * `gridHandlers[session]` exposes the page's onCellValueChanged for tests that need many edits (DY-135).
 */
if (typeof globalThis.structuredClone === "undefined") {
  (globalThis as { structuredClone?: unknown }).structuredClone = (
    v: unknown,
  ) => JSON.parse(JSON.stringify(v));
}
import { AxiosError } from "axios";

export const T0 = "2026-10-29T04:00:00.000Z";
export const T1 = "2026-10-29T04:05:00.000Z";

export const STALE_TEXT =
  "Dairy Trays data has changed since you last loaded it. Please refresh and re-apply your changes before saving again.";
export const RETRY_TEXT =
  "Your request conflicted with another update and could not be completed. Please retry.";
export const TIMEOUT_TEXT =
  "The request took too long and nothing was saved. Please retry.";
export const DISCREPANCY_TEXT =
  "This change would leave returned trays higher than the outstanding balance. Correct the returns first, then repeat the change";

export type RowSpec = {
  vehicleId: number;
  session?: "NIGHT" | "MORNING";
  inactive?: boolean;
  trayTypeId?: number;
  opening?: number;
  taken?: number;
  returned?: number;
};

/** A grid response as the backend builds it (dairy-trays.builder.ts). Tray type 1 is active, tray type 2 is inactive. */
export function dairyResponse(
  o: {
    status?: string;
    editable?: boolean;
    token?: string | null;
    rows?: RowSpec[];
    withInactiveTray?: boolean;
  } = {},
) {
  const status = o.status ?? "NIGHT_SUBMITTED";
  const specs = o.rows ?? [
    { vehicleId: 1, opening: 0, taken: 10, returned: 0 },
  ];

  const trayIds = o.withInactiveTray ? [1, 2] : [1];
  const trayGroup = (id: number) => ({
    headerName: `${id === 1 ? "Blue" : "Red"} Tray`,
    children: [
      { headerName: "Opening", field: `tray_${id}_opening`, editable: false },
      { headerName: "Trays", field: `tray_${id}`, editable: false },
      {
        headerName: "Returned",
        field: `tray_${id}_returned`,
        editable: id === 1,
      },
      { headerName: "Closing", field: `tray_${id}_closing`, editable: false },
    ],
  });

  const rows = specs.map((s) => {
    const opening = s.opening ?? 0;
    const taken = s.taken ?? 0;
    const returned = s.returned ?? 0;
    const row: Record<string, unknown> = {
      vehicleId: s.vehicleId,
      vehicleName: `Veh ${s.vehicleId}`,
      deliverySession: s.session ?? "NIGHT",
      readOnly: s.inactive === true,
    };
    for (const id of trayIds) {
      const own = id === (s.trayTypeId ?? 1);
      row[`tray_${id}_opening`] = own ? opening : 0;
      row[`tray_${id}`] = own ? taken : 0;
      row[`tray_${id}_returned`] = own ? returned : 0;
      row[`tray_${id}_closing`] = own ? opening + taken - returned : 0;
    }
    return row;
  });

  const totalsFor = (session: string) => {
    const mine = rows.filter((r) => r.deliverySession === session);
    const t: Record<string, unknown> = {
      totalVehicles: new Set(mine.map((r) => r.vehicleId)).size,
    };
    for (const id of trayIds) {
      const sum = (f: string) =>
        mine.reduce((a, r) => a + Number(r[f] ?? 0), 0);
      t[`tray_${id}`] = {
        opening: sum(`tray_${id}_opening`),
        trays: sum(`tray_${id}`),
        returned: sum(`tray_${id}_returned`),
        closing: sum(`tray_${id}_closing`),
      };
    }
    return t;
  };

  return {
    paper: { id: 1 },
    workflow: {
      status,
      editable:
        o.editable ?? (status === "NIGHT_SUBMITTED" || status === "REOPENED"),
    },
    dairyTraysUpdatedAt: o.token === undefined ? T0 : o.token,
    columns: [
      { headerName: "Vehicle", field: "vehicleName", pinned: "left" },
      { headerName: "BrandX Tray", children: trayIds.map(trayGroup) },
    ],
    rows,
    sessionTotals: { NIGHT: totalsFor("NIGHT"), MORNING: totalsFor("MORNING") },
  };
}

export const saveResult = (o: { changed?: boolean; token?: string } = {}) => ({
  success: true,
  changed: o.changed ?? true,
  message: "Dairy tray returns saved successfully",
  dairyTraysUpdatedAt: o.token ?? T1,
});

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

export function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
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
};

const leaves = (defs: ColDef[]): ColDef[] =>
  defs.flatMap((d) => (d.children ? leaves(d.children) : [d]));
const RETURNED = /^tray_\d+_returned$/;

export const gridHandlers: Record<string, (event: unknown) => void> = {};

export function DairyAgGridStub({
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
  const all = leaves(columnDefs);
  const returnedCols = all.filter((c) => c.field && RETURNED.test(c.field));
  const totals = pinnedBottomRowData[0];
  const session = String(
    totals?.deliverySession ?? rowData[0]?.deliverySession ?? "NIGHT",
  );
  if (onCellValueChanged) gridHandlers[session] = onCellValueChanged;

  const cell = (row: Row, col: ColDef) => {
    const field = col.field as string;
    const id = `${row.vehicleId}-${row.deliverySession}-${field}`;
    const editable =
      typeof col.editable === "function"
        ? Boolean(
            (col.editable as (p: unknown) => unknown)({
              data: row,
              node: { rowPinned: undefined },
            }),
          )
        : Boolean(col.editable);
    return (
      <div key={field}>
        <span data-testid={`view-${id}`}>{String(row[field] ?? "")}</span>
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
    <div data-testid={`grid-${session}`}>
      <div data-testid={`headers-${session}`}>
        {all.map((c) => c.headerName).join("|")}
      </div>
      {rowData.map((row) => (
        <div
          key={`${row.vehicleId}-${row.deliverySession}`}
          data-testid={`row-${row.vehicleId}-${row.deliverySession}`}
        >
          {returnedCols.map((c) => cell(row, c))}
        </div>
      ))}
      {totals && (
        <div data-testid={`total-${session}`}>
          {String(totals.vehicleName)}|
          {returnedCols.map((c) => String(totals[c.field as string])).join(",")}
        </div>
      )}
    </div>
  );
}
