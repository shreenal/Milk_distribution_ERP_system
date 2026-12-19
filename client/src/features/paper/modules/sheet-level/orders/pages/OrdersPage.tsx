import { useMemo, useState } from "react";
import type { CellValueChangedEvent } from "ag-grid-community";

import { usePaperContext } from "@/features/paper/context";
import { useAuthStore } from "@/features/auth/store/authStore";
import { toast } from "@/shared/components/ui/toast";

import {
  OrdersRepricePanel,
  OrdersToolbar,
  OrdersGrid,
  OrdersProductSelector,
} from "../components";

import { useSaveOrders } from "../mutations/useSaveOrders";
import { useOrders } from "../queries/useOrders";
import { useAvailableProducts } from "../queries/useAvailableProducts";

import type { OrdersColumn, OrdersRow } from "../types/orders.types";

// OD-5.2 / OD-5.3: 0 to 10000, at most 2 decimal places. Never rounded by the
// backend, so catch it here for a clear message. The backend still enforces it.
const MAX_QUANTITY = 10000;
const QUANTITY_PATTERN = /^\d+(\.\d{1,2})?$/;

function isValidQuantity(quantity: number) {
  return quantity <= MAX_QUANTITY && QUANTITY_PATTERN.test(String(quantity));
}

type QuantityEntry = {
  clientId: number;
  productId: number;
  quantity: number;
};

function getQuantityKey(clientId: number, productId: number) {
  return `${clientId}_${productId}`;
}

function collectLeafColumns(nodes: OrdersColumn[]): OrdersColumn[] {
  return nodes.flatMap((node) =>
    node.children.length > 0 ? collectLeafColumns(node.children) : [node],
  );
}

// Edited cells are always collected. With includeExistingLines, every cell
// that already has an order line is collected too (OD-13.6: the first
// morning save must send a delivered quantity for every existing line). A
// cell with no line has no value in the row and is never sent unless edited.
function collectQuantities(
  columns: OrdersColumn[],
  rows: OrdersRow[],
  editedQuantities: Record<string, number>,
  includeExistingLines: boolean,
): QuantityEntry[] {
  const leaves = collectLeafColumns(columns);
  const entries: QuantityEntry[] = [];

  for (const row of rows) {
    for (const column of leaves) {
      if (!column.productId || !column.field) {
        continue;
      }

      const key = getQuantityKey(row.clientId, column.productId);

      if (key in editedQuantities) {
        entries.push({
          clientId: row.clientId,
          productId: column.productId,
          quantity: editedQuantities[key],
        });
      } else if (includeExistingLines && row[column.field] !== undefined) {
        entries.push({
          clientId: row.clientId,
          productId: column.productId,
          quantity: Number(row[column.field]),
        });
      }
    }
  }

  return entries;
}

function applyEditedQuantities(
  rows: OrdersRow[],
  columns: OrdersColumn[],
  editedQuantities: Record<string, number>,
): OrdersRow[] {
  const productIds: number[] = [];

  function collectProductIds(nodes: OrdersColumn[]) {
    for (const node of nodes) {
      if (node.children.length > 0) {
        collectProductIds(node.children);
        continue;
      }

      if (node.productId && node.field) {
        productIds.push(node.productId);
      }
    }
  }

  collectProductIds(columns);

  return rows.map((row) => {
    const updatedRow = { ...row };

    for (const productId of productIds) {
      const quantityKey = getQuantityKey(row.clientId, productId);

      if (quantityKey in editedQuantities) {
        updatedRow[`product_${productId}`] = editedQuantities[quantityKey];
      }
    }

    return updatedRow;
  });
}

// The editor is mounted under the sheet id, so unaired edits can never reach
// another sheet: React throws the local state away in the same commit.
export default function OrdersPage() {
  const { selectedSheetId } = usePaperContext();

  return <OrdersSheet key={selectedSheetId ?? "none"} />;
}

function OrdersSheet() {
  const { selectedSheetId } = usePaperContext();
  const isAdmin = useAuthStore((state) => state.user?.role === "ADMIN");
  const [editedQuantities, setEditedQuantities] = useState<
    Record<string, number>
  >({});

  const { data, isLoading, error } = useOrders(selectedSheetId);

  const { data: milkProducts = [], isLoading: isMilkProductsLoading } =
    useAvailableProducts("MILK");

  const { data: nonMilkProducts = [], isLoading: isNonMilkProductsLoading } =
    useAvailableProducts("NON_MILK");

  const { saveNight, saveMorning, addProduct, removeProduct } = useSaveOrders({
    onSaveSuccess: () => setEditedQuantities({}),
    onStale: () => setEditedQuantities({}),
  });

  // Memoised so AG Grid receives the same array until an edit or a refetch
  // changes it, instead of a fresh row on every render (every keystroke).
  const milkRows = useMemo(
    () =>
      data
        ? applyEditedQuantities(
            data.milkGrid.rows,
            data.milkGrid.columns,
            editedQuantities,
          )
        : [],
    [data, editedQuantities],
  );

  const nonMilkRows = useMemo(
    () =>
      data
        ? applyEditedQuantities(
            data.nonMilkGrid.rows,
            data.nonMilkGrid.columns,
            editedQuantities,
          )
        : [],
    [data, editedQuantities],
  );

  if (selectedSheetId === null) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <p className="text-sm text-muted-foreground">No sheet selected.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading orders...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <p className="text-sm text-destructive">Failed to load orders.</p>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const sheetId = selectedSheetId;
  const ordersData = data;
  const { status, editable } = ordersData.workflow;
  // OD-12.1: the token every mutation must echo back.
  const expectedUpdatedAt = ordersData.itemsUpdatedAt;
  const canManageProducts = status === "DRAFT";

  // OD-4.4: the selector offers only products that are not already on this
  // sheet, so "Product already exists" cannot be hit from the UI.
  const sheetProductIds = new Set(
    collectLeafColumns([
      ...ordersData.milkGrid.columns,
      ...ordersData.nonMilkGrid.columns,
    ]).map((column) => column.productId),
  );

  const isNightEntry = status === "DRAFT";
  // OD-2.1: morning save is allowed in NIGHT_SUBMITTED and REOPENED.
  const isMorningEntry = status === "NIGHT_SUBMITTED" || status === "REOPENED";

  // OD-13.6: until a morning save has stored delivered quantities, the grid
  // only displays ordered values, so every existing line must be sent.
  const isFirstMorningSave =
    status === "NIGHT_SUBMITTED" &&
    ordersData.sheet.order_morning_entry_saved_at === null;

  const isSaving = isNightEntry
    ? saveNight.isPending
    : isMorningEntry
      ? saveMorning.isPending
      : false;

  function handleAddProduct(productId: number) {
    if (!canManageProducts) return;

    addProduct.mutate({
      sheetId,
      payload: {
        productId,
        expectedUpdatedAt,
      },
    });
  }

  function handleRemoveProduct(productId: number) {
    if (!canManageProducts) return;

    removeProduct.mutate({
      sheetId,
      productId,
      expectedUpdatedAt,
    });
  }

  function handleCellValueChanged(event: CellValueChangedEvent<OrdersRow>) {
    const row = event.data;
    const field = event.colDef.field;

    if (!row || !field || !field.startsWith("product_")) {
      return;
    }

    const productId = Number(field.replace("product_", ""));

    if (!Number.isInteger(productId) || productId <= 0) {
      return;
    }

    const quantityKey = getQuantityKey(row.clientId, productId);

    // B8: a blank or null cell is an explicit 0, the same as typing 0.
    const isBlank =
      event.newValue === null ||
      event.newValue === undefined ||
      event.newValue === "";

    setEditedQuantities((current) => ({
      ...current,
      [quantityKey]: isBlank ? 0 : Number(event.newValue),
    }));
  }

  function handleSave() {
    if (!editable || (!isNightEntry && !isMorningEntry)) {
      return;
    }

    const quantities = [
      ...collectQuantities(
        ordersData.milkGrid.columns,
        milkRows,
        editedQuantities,
        isFirstMorningSave,
      ),
      ...collectQuantities(
        ordersData.nonMilkGrid.columns,
        nonMilkRows,
        editedQuantities,
        isFirstMorningSave,
      ),
    ];

    // The backend requires at least one entry.
    if (quantities.length === 0) {
      toast.add({ type: "info", title: "No changes to save" });
      return;
    }

    const invalid = quantities.find((q) => !isValidQuantity(q.quantity));

    if (invalid) {
      toast.add({
        type: "error",
        title: "Invalid quantity",
        description: `Quantities must be between 0 and ${MAX_QUANTITY} with at most 2 decimal places (got ${invalid.quantity}).`,
      });
      return;
    }

    if (isNightEntry) {
      saveNight.mutate({
        sheetId,
        expectedUpdatedAt,
        entries: quantities.map(({ clientId, productId, quantity }) => ({
          clientId,
          productId,
          orderedQty: quantity,
        })),
      });

      return;
    }

    saveMorning.mutate({
      sheetId,
      expectedUpdatedAt,
      entries: quantities.map(({ clientId, productId, quantity }) => ({
        clientId,
        productId,
        deliveredQty: quantity,
      })),
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {(status === "DRAFT" ||
        status === "NIGHT_SUBMITTED" ||
        status === "REOPENED") && (
        <OrdersToolbar
          status={status}
          isFirstMorningSave={isFirstMorningSave}
          isSaving={isSaving}
          disabled={!editable}
          onSave={handleSave}
        />
      )}

      {/* OD-17: ADMIN only, REOPENED only (the backend enforces both). */}
      {isAdmin && status === "REOPENED" && (
        <OrdersRepricePanel
          paperId={ordersData.sheet.order_paper.id}
          disabled={Object.keys(editedQuantities).length > 0}
        />
      )}

      <section className="flex w-full flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">Milk</h3>

          {canManageProducts && (
            <OrdersProductSelector
              products={milkProducts.filter(
                (product) => !sheetProductIds.has(product.id),
              )}
              disabled={addProduct.isPending || isMilkProductsLoading}
              onAddProduct={handleAddProduct}
            />
          )}
        </div>

        {ordersData.milkGrid.columns.length === 0 ? (
          <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            No milk products on this sheet yet.
            {canManageProducts ? " Use Add product to start." : ""}
          </p>
        ) : (
          <OrdersGrid
            columns={ordersData.milkGrid.columns}
            rows={milkRows}
            totals={ordersData.milkGrid.totals}
            editable={editable}
            canRemoveProducts={canManageProducts}
            lockCellsWithoutLine={status === "REOPENED"}
            onCellValueChanged={handleCellValueChanged}
            onRemoveProduct={handleRemoveProduct}
          />
        )}
      </section>

      <section className="flex w-full flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">Non-Milk</h3>

          {canManageProducts && (
            <OrdersProductSelector
              products={nonMilkProducts.filter(
                (product) => !sheetProductIds.has(product.id),
              )}
              disabled={addProduct.isPending || isNonMilkProductsLoading}
              onAddProduct={handleAddProduct}
            />
          )}
        </div>

        {ordersData.nonMilkGrid.columns.length === 0 ? (
          <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            No non-milk products on this sheet yet.
            {canManageProducts ? " Use Add product to start." : ""}
          </p>
        ) : (
          <OrdersGrid
            columns={ordersData.nonMilkGrid.columns}
            rows={nonMilkRows}
            totals={ordersData.nonMilkGrid.totals}
            editable={editable}
            canRemoveProducts={canManageProducts}
            lockCellsWithoutLine={status === "REOPENED"}
            onCellValueChanged={handleCellValueChanged}
            onRemoveProduct={handleRemoveProduct}
          />
        )}
      </section>
    </div>
  );
}
