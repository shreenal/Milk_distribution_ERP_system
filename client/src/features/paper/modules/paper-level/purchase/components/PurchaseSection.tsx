import type { CellValueChangedEvent } from "ag-grid-community";

import { PurchaseGrid } from "./PurchaseGrid";
import type { PurchaseGridItem, PurchaseRow } from "../types/purchase.types";

type PurchaseSectionProps = {
  purchase: PurchaseGridItem;
  editable: boolean;
  onCellValueChanged: (
    event: CellValueChangedEvent<PurchaseRow>,
    purchase: PurchaseGridItem,
  ) => void;
  onToggleRemove: (
    row: PurchaseRow,
    field: string,
    purchase: PurchaseGridItem,
  ) => void;
};

export function PurchaseSection({
  purchase,
  editable,
  onCellValueChanged,
  onToggleRemove,
}: PurchaseSectionProps) {
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-base font-semibold">{purchase.brand.name}</h3>

        <p className="text-sm text-muted-foreground">
          {purchase.category === "MILK" ? "Milk" : "Non-Milk"} · Distributor{" "}
          {purchase.distributor.name}
        </p>

        {/* PD-46: shown separately, never combined. */}
        <p className="text-xs text-muted-foreground">
          Estimated (unsaved) {purchase.totals.estimatedTotalAmount.toFixed(2)}
          {" · "}
          Persisted (saved) {purchase.totals.persistedTotalAmount.toFixed(2)}
        </p>
      </div>

      <PurchaseGrid
        columns={purchase.columns}
        rows={purchase.rows}
        editable={editable}
        onCellValueChanged={(event) => onCellValueChanged(event, purchase)}
        onToggleRemove={(row, field) => onToggleRemove(row, field, purchase)}
      />
    </section>
  );
}
