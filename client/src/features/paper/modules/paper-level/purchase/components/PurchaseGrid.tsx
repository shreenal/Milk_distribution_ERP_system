import { useMemo } from "react";
import { AgGridReact } from "ag-grid-react";
import type {
  CellClassParams,
  CellValueChangedEvent,
  ColDef,
  ColGroupDef,
  EditableCallbackParams,
  ICellRendererParams,
  ValueParserParams,
} from "ag-grid-community";

import type {
  PurchaseCellMeta,
  PurchaseColumn,
  PurchaseRow,
  PurchaseVarianceMetadata,
} from "../types/purchase.types";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/shared/components/ui/tooltip";
import { toast } from "@/shared/components/ui/toast";
import { formatVarianceAmount, formatVariancePercentage } from "../utils";

const QTY_FIELD = /^product_\d+$/;
const MAX_PURCHASED_QTY = 10000; // PD-60

type GridContext = {
  editable: boolean;
  onToggleRemove: (row: PurchaseRow, field: string) => void;
};

type PurchaseGridProps = {
  columns: PurchaseColumn[];
  rows: PurchaseRow[];
  editable: boolean;
  onCellValueChanged: (event: CellValueChangedEvent<PurchaseRow>) => void;
  // PD-5: marks (or unmarks) a saved entry for deletion on the next save.
  onToggleRemove: (row: PurchaseRow, field: string) => void;
};

const metaOf = (data: PurchaseRow | undefined, field: string) =>
  data?.[`${field}_meta`] as PurchaseCellMeta | undefined;

// A cell is editable only when a current allocation exists (PD-4, PD-63) and
// it is not marked for removal.
function isCellEditable(data: PurchaseRow | undefined, field: string) {
  const meta = metaOf(data, field);

  return (
    !!meta &&
    meta.sourceAllocationId !== null &&
    data?.[`${field}_deleted`] !== true
  );
}

// PD-27 / PD-63: 0..allocated, at most 2 decimals. Blank = 0 (confirmed zero).
// Anything the backend would reject keeps the old value.
function parsePurchasedQty(params: ValueParserParams<PurchaseRow>): number {
  const raw = params.newValue;

  if (raw === "" || raw === null || raw === undefined) {
    return 0;
  }

  const field = params.colDef.field;
  const value = Number(raw);
  const cents = value * 100;
  const cap = field
    ? (metaOf(params.data, field)?.sourceAllocatedQty ?? null)
    : null;

  const isValid =
    Number.isFinite(value) &&
    value >= 0 &&
    value <= MAX_PURCHASED_QTY &&
    Math.abs(cents - Math.round(cents)) < 1e-9 &&
    cap !== null &&
    value <= cap;

  if (!isValid) {
    toast.add({
      title: "Invalid quantity",
      description:
        cap === null
          ? "This cell has no current allocation."
          : `Enter a number from 0 to ${cap} (the allocated quantity) with at most 2 decimals.`,
      type: "error",
    });

    return params.oldValue as number;
  }

  return value;
}

export function PurchaseGrid({
  columns,
  rows,
  editable,
  onCellValueChanged,
  onToggleRemove,
}: PurchaseGridProps) {
  const columnDefs = useMemo(
    () => buildColumnDefs(columns, editable),
    [columns, editable],
  );

  const context = useMemo<GridContext>(
    () => ({ editable, onToggleRemove }),
    [editable, onToggleRemove],
  );

  return (
    <TooltipProvider>
      <div className="w-full overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <div className="ag-theme-quartz w-full">
          <AgGridReact<PurchaseRow>
            rowData={rows}
            columnDefs={columnDefs}
            context={context}
            domLayout="autoHeight"
            headerHeight={40}
            rowHeight={44}
            defaultColDef={{
              sortable: false,
              filter: false,
              resizable: true,
            }}
            onCellValueChanged={onCellValueChanged}
            rowClassRules={{
              "bg-amber-50 dark:bg-amber-950/30": (params) => {
                if (!params.data) return false;

                return Object.entries(params.data).some(([field, val]) => {
                  if (
                    !field.endsWith("_variance") ||
                    !val ||
                    typeof val !== "object"
                  ) {
                    return false;
                  }

                  const variance = val as PurchaseVarianceMetadata;

                  return variance.hasVariance;
                });
              },
            }}
          />
        </div>
      </div>
    </TooltipProvider>
  );
}

function buildColumnDefs(
  columns: PurchaseColumn[],
  editable: boolean,
): (ColDef<PurchaseRow> | ColGroupDef<PurchaseRow>)[] {
  const totalClass =
    "font-mono text-sm font-bold text-slate-900 dark:text-slate-50";
  const formatTotal = (value: unknown) => Number(value ?? 0).toFixed(2);

  return [
    {
      headerName: "Vehicle",
      field: "vehicleName",
      editable: false,
      width: 120,
      minWidth: 100,
      pinned: "left",
      headerClass: "font-mono font-semibold text-slate-900 dark:text-slate-50",
      cellClass: "font-semibold text-slate-900 dark:text-slate-50",
    },

    {
      headerName: "Session",
      field: "deliverySession",
      editable: false,
      width: 100,
      minWidth: 90,
      pinned: "left",
      headerClass: "font-mono font-semibold text-slate-600 dark:text-slate-300",
      valueFormatter: (params) =>
        (params.value as string) === "NIGHT" ? "Night" : "Morning",
    },

    ...buildProductColumnDefs(columns, editable),

    // PD-45 / PD-46: the two totals are never combined.
    {
      headerName: "Estimated (unsaved)",
      field: "estimatedTotalAmount",
      editable: false,
      width: 140,
      minWidth: 120,
      pinned: "right",
      type: "numericColumn",
      cellClass: totalClass,
      valueFormatter: (params) => formatTotal(params.value),
    },
    {
      headerName: "Persisted (saved)",
      field: "persistedTotalAmount",
      editable: false,
      width: 140,
      minWidth: 120,
      pinned: "right",
      type: "numericColumn",
      cellClass: totalClass,
      valueFormatter: (params) => formatTotal(params.value),
    },
  ];
}

function cellClass(params: CellClassParams<PurchaseRow>): string {
  const field = params.colDef.field;
  const base = "font-mono text-sm font-bold text-slate-900 dark:text-slate-50";

  if (!field || !params.data) return base;

  const meta = metaOf(params.data, field);

  if (!meta) return `${base} bg-slate-50 dark:bg-slate-900/40`;
  if (params.data[`${field}_deleted`] === true)
    return `${base} line-through opacity-50`;
  if (meta.rateStatus === "MISSING_CONFIGURATION")
    return `${base} bg-red-50 dark:bg-red-950/30`;
  if (params.data[`${field}_stale`] === true)
    return `${base} bg-amber-100 dark:bg-amber-900/30`;
  if (!meta.tracked) return `${base} italic text-slate-500 dark:text-slate-400`;

  return base;
}

function buildProductColumnDefs(
  columns: PurchaseColumn[],
  editable: boolean,
): (ColDef<PurchaseRow> | ColGroupDef<PurchaseRow>)[] {
  return columns.map(
    (column): ColDef<PurchaseRow> | ColGroupDef<PurchaseRow> => {
      // The backend turns every size node into Quantity / Rate / Amount
      // children. Only Quantity is a grid column; rate and amount are shown in
      // its tooltip.
      const quantityChild = column.children?.find(
        (child) => child.field !== undefined && QTY_FIELD.test(child.field),
      );

      if (quantityChild?.field) {
        const field = quantityChild.field;

        return {
          headerName: column.headerName,
          field,
          editable: (params: EditableCallbackParams<PurchaseRow>) =>
            editable &&
            quantityChild.editable === true &&
            isCellEditable(params.data, field),
          cellRenderer: PurchaseQuantityCellRenderer,
          valueParser: parsePurchasedQty,
          cellClass,
          headerClass:
            "font-mono font-semibold text-slate-700 dark:text-slate-200 uppercase text-xs tracking-wider",
          type: "numericColumn",
          width: 110,
          minWidth: 100,
        };
      }

      if (column.children && column.children.length > 0) {
        return {
          headerName: column.headerName,
          headerClass:
            "font-mono font-semibold text-slate-700 dark:text-slate-200 uppercase text-xs tracking-wider",
          children: buildProductColumnDefs(column.children, editable),
        };
      }

      return {
        headerName: column.headerName,
        field: column.field,
        editable: false,
        type: "numericColumn",
        width: 90,
        minWidth: 80,
      };
    },
  );
}

function PurchaseQuantityCellRenderer(
  params: ICellRendererParams<PurchaseRow>,
) {
  const field = params.colDef?.field;
  const data = params.data;
  const context = params.context as GridContext;

  if (!field || !data) {
    return <span>{String(params.value ?? "")}</span>;
  }

  const meta = metaOf(data, field);

  // No allocation and no saved entry: nothing can be purchased here.
  if (!meta) {
    return <span className="text-muted-foreground">–</span>;
  }

  const quantity = Number(params.value ?? 0);
  const rate = data[`${field}_rate`] as number | null | undefined;
  const amount = data[`${field}_amount`] as number | null | undefined;
  const variance = data[`${field}_variance`] as
    PurchaseVarianceMetadata | undefined;
  const isStale = data[`${field}_stale`] === true;
  const isDeleted = data[`${field}_deleted`] === true;
  const missing = meta.rateStatus === "MISSING_CONFIGURATION";

  // Only a saved entry can be removed (PD-5).
  const canRemove = context.editable && meta.entryId !== null;

  return (
    <div className="flex items-center gap-1">
      <Tooltip>
        <TooltipTrigger>
          <span className="cursor-default">{quantity}</span>
        </TooltipTrigger>

        <TooltipContent
          side="top"
          align="center"
          className="w-60 border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50"
        >
          <div className="min-w-48 space-y-1.5 text-xs">
            <div className="flex justify-between gap-6">
              <span className="text-muted-foreground">Status</span>
              <span className="font-semibold">
                {isDeleted
                  ? "Marked for removal"
                  : meta.tracked
                    ? "Saved"
                    : "Not saved yet"}
              </span>
            </div>

            <div className="flex justify-between gap-6">
              <span className="text-muted-foreground">
                Rate, basic ({meta.rateType === "FROZEN" ? "frozen" : "live"})
              </span>
              <span className="font-mono font-semibold">
                {missing || rate == null ? "–" : rate.toFixed(2)}
              </span>
            </div>

            <div className="flex justify-between gap-6">
              <span className="text-muted-foreground">Amount, incl. GST</span>
              <span className="font-mono font-semibold">
                {missing || amount == null ? "–" : amount.toFixed(2)}
              </span>
            </div>

            {missing && (
              <p className="text-red-600 dark:text-red-400">
                Missing configuration
                {meta.rateIssue ? ` (${meta.rateIssue})` : ""}. A new positive
                quantity cannot be saved until it is fixed.
              </p>
            )}

            {meta.sourceAllocatedQty !== null && (
              <div className="flex justify-between gap-6">
                <span className="text-muted-foreground">Allocated now</span>
                <span className="font-mono font-semibold">
                  {meta.sourceAllocatedQty}
                </span>
              </div>
            )}

            {meta.sourceAllocationId === null && meta.tracked && (
              <p className="text-red-600 dark:text-red-400">
                The allocation for this entry was removed. It cannot be edited;
                remove it.
              </p>
            )}

            {isStale && (
              <p className="text-amber-700 dark:text-amber-300">
                Stale: saved against an allocation of{" "}
                {meta.snapshotAllocatedQty ?? "–"}. Review and save again.
              </p>
            )}

            {variance && (
              <>
                <div className="my-1 border-t border-border" />

                <div className="flex justify-between gap-6">
                  <span className="text-muted-foreground">Variance</span>
                  <span className="font-mono font-semibold">
                    {variance.status}
                  </span>
                </div>

                <div className="flex justify-between gap-6">
                  <span className="text-muted-foreground">Allocated</span>
                  <span className="font-mono font-semibold">
                    {variance.allocatedQty}
                  </span>
                </div>

                <div className="flex justify-between gap-6">
                  <span className="text-muted-foreground">Purchased</span>
                  <span className="font-mono font-semibold">
                    {variance.purchasedQty}
                  </span>
                </div>

                <div className="flex justify-between gap-6">
                  <span className="text-muted-foreground">Difference</span>
                  <span className="font-mono font-semibold">
                    {formatVarianceAmount(variance.variance)}
                    {variance.signedVariancePercentage !== null &&
                      ` (${formatVariancePercentage(variance.signedVariancePercentage)})`}
                  </span>
                </div>

                {variance.fulfillmentPercentage !== null && (
                  <div className="flex justify-between gap-6">
                    <span className="text-muted-foreground">Fulfilled</span>
                    <span className="font-mono font-semibold">
                      {formatVariancePercentage(variance.fulfillmentPercentage)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between gap-6">
                  <span className="text-muted-foreground">Severity</span>
                  <span className="font-mono font-semibold">
                    {variance.severity}
                    {variance.shortfallWarning ? " – shortfall warning" : ""}
                  </span>
                </div>
              </>
            )}
          </div>
        </TooltipContent>
      </Tooltip>

      {canRemove && (
        <button
          type="button"
          className="ml-1 rounded px-1 text-xs font-normal text-muted-foreground hover:text-destructive"
          title={isDeleted ? "Undo removal" : "Remove this saved entry"}
          onClick={(event) => {
            event.stopPropagation();
            context.onToggleRemove(data, field);
          }}
        >
          {isDeleted ? "Undo" : "×"}
        </button>
      )}
    </div>
  );
}
