import { useMemo } from "react";
import {
  AllCommunityModule,
  ModuleRegistry,
  themeQuartz,
  type CellValueChangedEvent,
  type ColDef,
  type ColGroupDef,
  type IHeaderParams,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { X } from "lucide-react";

import type {
  OrdersColumn,
  OrdersGrid as OrdersGridData,
  OrdersRow,
} from "../types/orders.types";

ModuleRegistry.registerModules([AllCommunityModule]);

type OrdersGridProps = {
  columns: OrdersColumn[];
  rows: OrdersRow[];
  // OD-3.5: client count and total bill amount, shown as a pinned total row.
  totals?: OrdersGridData["totals"];
  editable: boolean;
  canRemoveProducts?: boolean;
  // OD-7.11: on a REOPENED paper only existing lines can be corrected, so
  // cells that have no line are not editable.
  lockCellsWithoutLine?: boolean;
  onCellValueChanged?: (event: CellValueChangedEvent<OrdersRow>) => void;
  onRemoveProduct?: (productId: number) => void;
};

type ProductHeaderParams = IHeaderParams & {
  productId?: number;
  onRemoveProduct?: (productId: number) => void;
};

type AnyColDef = ColDef<OrdersRow> | ColGroupDef<OrdersRow>;

// Header hierarchy: brand reads first, the levels between it and the size
// are quiet context, and the size (the real column label) is the strongest.
const GROUP_CENTER = "[&_.ag-header-group-cell-label]:justify-center";
const GROUP_BRAND = `${GROUP_CENTER} [&_.ag-header-group-text]:font-semibold`;
const GROUP_CONTEXT = `${GROUP_CENTER} [&_.ag-header-group-text]:text-xs [&_.ag-header-group-text]:font-normal [&_.ag-header-group-text]:text-muted-foreground`;
const LEAF_HEADER =
  "[&_.ag-header-cell-label]:justify-center [&_.ag-header-cell-text]:font-semibold";

// Editable cells get a faint fill so the grid reads as a form.
const EDITABLE_CELL = "bg-muted/30 hover:bg-muted/60";

// Stable identities: AG Grid compares these props, so rebuilding them on
// every render makes it re-render the whole grid.
const DEFAULT_COL_DEF: ColDef<OrdersRow> = {
  resizable: true,
  sortable: false,
  filter: false,
};

const getTotalRowStyle = (params: { node: { rowPinned?: string | null } }) =>
  params.node.rowPinned ? { fontWeight: 600 } : undefined;

const rupees = (value: unknown) =>
  value === null || value === undefined || value === ""
    ? ""
    : Number(value).toLocaleString("en-IN", {
        style: "currency",
        currency: "INR",
      });

// headerComponentParams alone renders nothing; this is the header that
// actually shows the remove control (OD-11.3).
function ProductColumnHeader({
  displayName,
  productId,
  onRemoveProduct,
}: ProductHeaderParams) {
  return (
    <div className="flex w-full items-center justify-center gap-1">
      <span className="font-semibold">{displayName}</span>

      {productId !== undefined && onRemoveProduct && (
        <button
          type="button"
          aria-label={`Remove ${displayName} column`}
          title="Remove product from this sheet"
          className="text-muted-foreground hover:text-foreground"
          onClick={() => onRemoveProduct(productId)}
        >
          <X className="size-3" />
        </button>
      )}
    </div>
  );
}

function buildColumnDefs(
  nodes: OrdersColumn[],
  editable: boolean,
  canRemoveProducts?: boolean,
  onRemoveProduct?: (productId: number) => void,
  lockCellsWithoutLine = false,
  depth = 0,
): AnyColDef[] {
  return nodes.map((node) => {
    if (node.children.length > 0) {
      return {
        headerName: node.headerName,
        headerClass: depth === 0 ? GROUP_BRAND : GROUP_CONTEXT,
        children: buildColumnDefs(
          node.children,
          editable,
          canRemoveProducts,
          onRemoveProduct,
          lockCellsWithoutLine,
          depth + 1,
        ),
      };
    }

    const isEditable = editable && node.editable === true;

    // A cell with no line has no value in its row (OD-3.4, OD-7.11).
    const canEditCell = (params: {
      node: { rowPinned?: string | null };
      data?: OrdersRow;
    }) =>
      isEditable &&
      !params.node.rowPinned &&
      (!lockCellsWithoutLine ||
        (node.field !== undefined && params.data?.[node.field] !== undefined));

    return {
      headerName: node.headerName,
      field: node.field,
      // The pinned total row is never editable.
      editable: canEditCell,
      // Product columns share the free width instead of leaving a gap
      // before Bill Amount.
      flex: 1,
      minWidth: 90,
      headerClass: LEAF_HEADER,
      cellStyle: { textAlign: "center" },
      cellClass: (params) => (canEditCell(params) ? EDITABLE_CELL : ""),

      // Product-level action belongs on the leaf column.
      ...(canRemoveProducts && onRemoveProduct
        ? { headerComponent: ProductColumnHeader }
        : {}),
      headerComponentParams: {
        productId: node.productId,
        onRemoveProduct: canRemoveProducts ? onRemoveProduct : undefined,
      },
    };
  });
}

export function OrdersGrid({
  columns,
  rows,
  totals,
  editable,
  canRemoveProducts = false,
  lockCellsWithoutLine = false,
  onCellValueChanged,
  onRemoveProduct,
}: OrdersGridProps) {
  const columnDefs = useMemo<AnyColDef[]>(
    () => [
      {
        headerName: "Client",
        field: "clientName",
        pinned: "left",
        editable: false,
        minWidth: 180,
      },
      ...buildColumnDefs(
        columns,
        editable,
        canRemoveProducts,
        onRemoveProduct,
        lockCellsWithoutLine,
      ),

      {
        headerName: "Bill Amount",
        field: "billAmount",
        pinned: "right",
        editable: false,
        type: "numericColumn",
        minWidth: 130,
        valueFormatter: (params) => rupees(params.value),
        // A column of identical zeros should not draw the eye.
        cellClass: (params) =>
          Number(params.value) === 0 ? "text-muted-foreground" : "",
      },
    ],
    [
      columns,
      editable,
      canRemoveProducts,
      onRemoveProduct,
      lockCellsWithoutLine,
    ],
  );

  const totalRow = useMemo<OrdersRow[]>(
    () =>
      totals
        ? [
            {
              clientId: 0,
              clientName: `Total (${totals.totalClients} ${
                totals.totalClients === 1 ? "client" : "clients"
              })`,
              billAmount: totals.totalBillAmount,
            },
          ]
        : [],
    [totals],
  );

  return (
    <div className="ag-theme-quartz h-full w-full">
      <div className="w-full">
        <AgGridReact<OrdersRow>
          theme={themeQuartz}
          rowData={rows}
          pinnedBottomRowData={totalRow}
          getRowStyle={getTotalRowStyle}
          columnDefs={columnDefs}
          domLayout="autoHeight"
          headerHeight={36}
          groupHeaderHeight={32}
          defaultColDef={DEFAULT_COL_DEF}
          singleClickEdit
          stopEditingWhenCellsLoseFocus
          suppressMovableColumns
          onCellValueChanged={onCellValueChanged}
        />
      </div>
    </div>
  );
}
