/**
 * Shared helpers for the Collections UI scenario specs.
 *
 * AgGridStub replaces `ag-grid-react`. It receives the exact column definitions CollectionsGrid builds and
 * renders one <input> per EDITABLE cell and one <span> per read-only cell. Like AG Grid it runs the column's
 * valueParser and MUTATES the row object before calling onCellValueChanged (the page relies on that).
 * Two grids render on the page (milk, then non-milk); both have data-testid="grid", so specs scope with
 * within(grids[0]) / within(grids[1]).
 */
import { AxiosError } from "axios";

import type {
  CollectionRow,
  CollectionsColumn,
  CollectionsResponse,
} from "../types/collections.types";

export const T0 = "2026-10-29T04:00:00.000Z";
export const T1 = "2026-10-29T04:05:00.000Z";
export const T2 = "2026-10-29T04:10:00.000Z";

export type RowSpec = Partial<CollectionRow> & { clientId: number };

const columns = (admin: boolean): CollectionsColumn[] => [
  { field: "clientCode", headerName: "Client Code", editable: false },
  { field: "clientName", headerName: "Client Name", editable: false },
  {
    headerName: "Night Entry",
    children: [
      { field: "officeCashCollection", headerName: "Office Cash Collection" },
    ],
  },
  {
    headerName: "Morning Entry",
    children: [
      { field: "cashCollection", headerName: "Cash Collection" },
      { field: "chequeCollection", headerName: "Cheque Collection" },
    ],
  },
  { field: "employeeTotal", headerName: "Total (Employee)", editable: false },
  ...(admin
    ? [
        {
          headerName: "Admin Entry",
          children: [
            {
              field: "onlineCollection",
              headerName: "Online Collection (UPI)",
            },
            { field: "bankDeposit", headerName: "Bank Deposit" },
          ],
        },
        { field: "adminTotal", headerName: "Total (Admin)", editable: false },
        { field: "grandTotal", headerName: "Grand Total", editable: false },
      ]
    : []),
];

const fullRow = (r: RowSpec, admin: boolean): CollectionRow =>
  ({
    collectionId: null,
    clientCode: null,
    clientName: `Client ${r.clientId}`,
    officeCashCollection: 0,
    cashCollection: 0,
    chequeCollection: 0,
    employeeTotal: 0,
    ...(admin
      ? { onlineCollection: 0, bankDeposit: 0, adminTotal: 0, grandTotal: 0 }
      : {}),
    ...r,
  }) as CollectionRow;

export function collectionsResponse(o: {
  status?: string;
  token?: string | null;
  admin?: boolean;
  milk?: RowSpec[];
  nonMilk?: RowSpec[];
  permissions?: Partial<CollectionsResponse["workflow"]["permissions"]>;
}): CollectionsResponse {
  const admin = o.admin ?? false;
  const grid = (specs: RowSpec[]) => {
    const rows = specs.map((r) => fullRow(r, admin));
    return {
      columns: columns(admin),
      rows,
      totals: {
        totalClients: rows.length,
        officeCashCollection: 0,
        cashCollection: 0,
        chequeCollection: 0,
        employeeTotal: 0,
        ...(admin
          ? {
              onlineCollection: 0,
              bankDeposit: 0,
              adminTotal: 0,
              grandTotal: 0,
            }
          : {}),
      },
    };
  };
  return {
    sheet: { id: 1, orderPaperId: 1, groupId: 1, groupName: "Route 1" },
    workflow: {
      status: o.status ?? "NIGHT_SUBMITTED",
      permissions: {
        canEditNightCollections: true,
        canEditMorningCollections: true,
        canEditAdminCollections: false,
        canFinalize: false,
        ...(o.permissions ?? {}),
      },
    },
    collectionsUpdatedAt: o.token === undefined ? T0 : o.token,
    milkCollectionGrid: grid(o.milk ?? [{ clientId: 10 }]),
    nonMilkCollectionGrid: grid(o.nonMilk ?? []),
  } as unknown as CollectionsResponse;
}

export const saveResponse = (token: string | null, changed = true) => ({
  success: true,
  changed,
  message: "saved",
  collectionsUpdatedAt: token,
  totals: {
    totalClients: 0,
    officeCashCollection: 0,
    cashCollection: 0,
    chequeCollection: 0,
    employeeTotal: 0,
  },
});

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
  editable?: boolean;
  valueParser?: (p: { newValue: unknown }) => unknown;
};
const leaves = (defs: ColDef[]): ColDef[] =>
  defs.flatMap((d) => (d.children ? leaves(d.children) : [d]));

type StubProps = {
  columnDefs: ColDef[];
  rowData?: CollectionRow[];
  pinnedBottomRowData?: Record<string, unknown>[];
  onCellValueChanged?: (event: unknown) => void;
};

export function AgGridStub({
  columnDefs,
  rowData = [],
  pinnedBottomRowData = [],
  onCellValueChanged,
}: StubProps) {
  const cols = leaves(columnDefs);
  return (
    <div data-testid="grid">
      <div data-testid="grid-headers">
        {cols.map((c) => (
          <span key={c.field ?? c.headerName}>{c.headerName}</span>
        ))}
      </div>
      {rowData.map((row) => (
        <div key={row.clientId} data-testid={`row-${row.clientId}`}>
          {cols
            .filter((c) => c.field)
            .map((col) => {
              const field = col.field as string;
              const raw = (row as unknown as Record<string, unknown>)[field];
              const text = raw === undefined || raw === null ? "" : String(raw);
              const testId = `cell-${row.clientId}-${field}`;
              if (!col.editable) {
                return (
                  <span key={field} data-testid={testId}>
                    {text}
                  </span>
                );
              }
              return (
                <input
                  key={field}
                  data-testid={testId}
                  value={text}
                  onChange={(e) => {
                    const parsed = col.valueParser
                      ? col.valueParser({ newValue: e.target.value })
                      : e.target.value;
                    (row as unknown as Record<string, unknown>)[field] = parsed;
                    onCellValueChanged?.({
                      data: row,
                      colDef: { field },
                      newValue: parsed,
                    });
                  }}
                />
              );
            })}
        </div>
      ))}
      {pinnedBottomRowData.map((row, i) => (
        <div key={i} data-testid="row-total">
          {cols
            .filter((c) => c.field)
            .map((c) => (
              <span key={c.field} data-testid={`total-${c.field}`}>
                {String(row[c.field as string] ?? "")}
              </span>
            ))}
        </div>
      ))}
    </div>
  );
}
