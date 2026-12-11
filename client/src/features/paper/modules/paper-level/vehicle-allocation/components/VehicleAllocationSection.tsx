import type { CellValueChangedEvent } from "ag-grid-community";

import { VehicleAllocationGrid } from "./VehicleAllocationGrid";
import type {
  VehicleAllocationGrid as VehicleAllocationGridData,
  VehicleAllocationRow,
} from "../types/vehicle-allocation.types";

type VehicleAllocationSectionProps = {
  allocation: VehicleAllocationGridData;
  editable: boolean;
  onCellValueChanged: (
    event: CellValueChangedEvent<VehicleAllocationRow>,
    allocation: VehicleAllocationGridData,
  ) => void;
};

export function VehicleAllocationSection({
  allocation,
  editable,
  onCellValueChanged,
}: VehicleAllocationSectionProps) {
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-base font-semibold">{allocation.brand.name}</h3>

        <p className="text-sm text-muted-foreground">
          {/* FIX F6 (consistency review): the backend now returns
              distributor.name for Vehicle Allocation the same way it already
              does for Purchase (see PurchaseSection.tsx), so this no longer
              needs to fall back to a raw id. */}
          {allocation.category === "MILK" ? "Milk" : "Non-Milk"} · Distributor{" "}
          {allocation.distributor.name}
        </p>
      </div>

      <VehicleAllocationGrid
        columns={allocation.columns}
        rows={allocation.rows}
        totals={allocation.totals}
        editable={editable}
        onCellValueChanged={(event) => onCellValueChanged(event, allocation)}
      />
    </section>
  );
}
