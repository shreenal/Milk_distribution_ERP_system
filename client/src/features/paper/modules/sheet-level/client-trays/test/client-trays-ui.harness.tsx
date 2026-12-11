/**
 * Shared helpers for the Client Trays UI scenario spec (same approach as orders-ui.harness.tsx).
 *
 * TrayAgGridStub replaces `ag-grid-react`. It receives the exact column definitions ClientsGrid builds and
 * renders one <input> per EDITABLE cell and one <span> per read-only cell, evaluating each column's `editable`
 * callback the way AG Grid would (including `node.rowPinned` for the totals row). Like AG Grid, an edit MUTATES
 * the row object and reports it as `event.data`, so several edits of one row accumulate.
 *
 * Both grids (milk, non-milk) render a `data-testid="grid"` block, in that order. Use `within(grids[0])`.
 */
import { AxiosError } from "axios";

import type {
  ClientTrayColumnNode,
  ClientTrayRow,
  ClientTraysResponse,
} from "../types/client-trays.types";

export const T0 = "2026-10-29T04:00:00.000Z";
export const T1 = "2026-10-29T04:05:00.000Z";

export type TrayTypeSpec = { id: number; active?: boolean };

export function trayColumns(types: TrayTypeSpec[]): ClientTrayColumnNode[] {
  if (types.length === 0) {
    return [{ headerName: "Client", field: "clientName", pinned: "left" }];
  }

  return [
    { headerName: "Client", field: "clientName", pinned: "left" },
    {
      headerName: "Brand Tray",
      children: types.map((t) => ({
        headerName: `Colour${t.id} Tray`,
        children: [
          {
            headerName: "Opening",
            field: `tray_${t.id}_opening`,
            editable: false,
          },
          { headerName: "Trays", field: `tray_${t.id}`, editable: false },
          {
            headerName: "Returned",
            field: `tray_${t.id}_returned`,
            editable: t.active ?? true,
          },
          {
            headerName: "Closing",
            field: `tray_${t.id}_closing`,
            editable: false,
          },
        ],
      })),
    },
  ];
}

function trayRow(
  clientId: number,
  types: TrayTypeSpec[],
  returned: (trayTypeId: number) => number,
): ClientTrayRow {
  const row: ClientTrayRow = { clientId, clientName: `Client ${clientId}` };

  for (const t of types) {
    const r = returned(t.id);
    row[`tray_${t.id}_opening`] = 0;
    row[`tray_${t.id}`] = 5;
    row[`tray_${t.id}_returned`] = r;
    row[`tray_${t.id}_closing`] = 5 - r;
  }

  return row;
}

export type TrayFixture = {
  status?: string;
  editable?: boolean;
  token?: string | null;
  types?: TrayTypeSpec[];
  milkClients?: number[];
  nonMilkClients?: number[];
  returned?: (
    category: "MILK" | "NON_MILK",
    clientId: number,
    trayTypeId: number,
  ) => number;
};

export function traySheet(o: TrayFixture = {}): ClientTraysResponse {
  const status = o.status ?? "NIGHT_SUBMITTED";
  const types = o.types ?? [{ id: 1 }, { id: 2, active: false }];
  const returned = o.returned ?? (() => 0);

  const grid = (category: "MILK" | "NON_MILK", clients: number[]) => {
    const rows = clients.map((id) =>
      trayRow(id, types, (t) => returned(category, id, t)),
    );
    const totals: Record<string, unknown> = { totalClients: rows.length };

    for (const t of types) {
      totals[`tray_${t.id}`] = {
        opening: 0,
        taken: rows.length * 5,
        returned: rows.reduce(
          (s, r) => s + Number(r[`tray_${t.id}_returned`]),
          0,
        ),
        closing: rows.reduce(
          (s, r) => s + Number(r[`tray_${t.id}_closing`]),
          0,
        ),
      };
    }

    return { columns: trayColumns(clients.length ? types : []), rows, totals };
  };

  return {
    sheet: {
      id: 1,
      client_trays_updated_at: o.token === undefined ? T0 : o.token,
      order_paper: { status },
    },
    workflow: { status, editable: o.editable ?? true },
    milkTrayGrid: grid("MILK", o.milkClients ?? [10, 11]),
    nonMilkTrayGrid: grid("NON_MILK", o.nonMilkClients ?? [10]),
  } as unknown as ClientTraysResponse;
}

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
type ColDef = {
  headerName?: string;
  field?: string;
  children?: ColDef[];
  editable?: unknown;
};

const leaves = (defs: ColDef[]): ColDef[] =>
  defs.flatMap((d) => (d.children ? leaves(d.children) : [d]));

const isEditable = (
  col: ColDef,
  row: ClientTrayRow,
  rowPinned: "bottom" | null,
) =>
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
  rowData?: ClientTrayRow[];
  pinnedBottomRowData?: ClientTrayRow[];
  onCellValueChanged?: (event: unknown) => void;
};

export function TrayAgGridStub({
  columnDefs,
  rowData = [],
  pinnedBottomRowData = [],
  onCellValueChanged,
}: StubProps) {
  const cols = leaves(columnDefs).filter((c) => c.field);

  const cell = (
    row: ClientTrayRow,
    col: ColDef,
    rowPinned: "bottom" | null,
  ) => {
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
          onChange={(e) => {
            // AG Grid writes the edit into the row object, then reports the row.
            row[field] = e.target.value;
            onCellValueChanged?.({
              data: row,
              colDef: { field },
              newValue: e.target.value,
            });
          }}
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
        {cols.map((c) => (
          <span key={c.field}>{c.headerName}</span>
        ))}
      </div>
      {rowData.map((row) => (
        <div key={row.clientId} data-testid={`row-${row.clientId}`}>
          {cols.map((c) => cell(row, c, null))}
        </div>
      ))}
      {pinnedBottomRowData.map((row) => (
        <div key="total" data-testid="row-total">
          {cols.map((c) => cell(row, c, "bottom"))}
        </div>
      ))}
    </div>
  );
}
