import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
} from "../../shared/components";

import type { ProductOrderUnit } from "../types/product-order-units.types";

interface ProductOrderUnitsTableProps {
  productOrderUnits: ProductOrderUnit[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function ProductOrderUnitsTable({
  productOrderUnits,
  onEdit,
  onDelete,
  isDeleting = false,
}: ProductOrderUnitsTableProps) {
  return (
    <MasterTable
      headers={[
        { label: "Order Unit Type" },
        { label: "Units per Order Unit" },
        { label: "Pricing Quantity" },
        { label: "Pricing Unit" },
      ]}
      hasActions
      empty={productOrderUnits.length === 0}
      emptyMessage="No product order units found"
    >
      {productOrderUnits.map((productOrderUnit) => (
        <MasterTableRow key={productOrderUnit.id}>
          <MasterTableCell>
            {productOrderUnit.order_unit_type?.name ??
              `#${productOrderUnit.order_unit_type_id}`}
          </MasterTableCell>

          <MasterTableCell>
            {productOrderUnit.units_per_order_unit}
          </MasterTableCell>

          <MasterTableCell>{productOrderUnit.pricing_quantity}</MasterTableCell>

          <MasterTableCell>{productOrderUnit.pricing_unit}</MasterTableCell>
          <MasterTableActions
            entity="product-order-unit"
            name={
              productOrderUnit.order_unit_type?.name ??
              `#${productOrderUnit.order_unit_type_id}`
            }
            onEdit={() => onEdit(productOrderUnit.id)}
            onDelete={() => onDelete(productOrderUnit.id)}
            isDeleting={isDeleting}
          />
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
