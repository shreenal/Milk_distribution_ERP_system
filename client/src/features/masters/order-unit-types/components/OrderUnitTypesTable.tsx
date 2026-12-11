import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
} from "../../shared/components";

import type { OrderUnitType } from "../types/order-unit-types.types";

interface OrderUnitTypesTableProps {
  orderUnitTypes: OrderUnitType[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function OrderUnitTypesTable({
  orderUnitTypes,
  onEdit,
  onDelete,
  isDeleting = false,
}: OrderUnitTypesTableProps) {
  return (
    <MasterTable
      headers={[{ label: "Name" }]}
      hasActions
      empty={orderUnitTypes.length === 0}
      emptyMessage="No order unit types found"
    >
      {orderUnitTypes.map((orderUnitType) => (
        <MasterTableRow key={orderUnitType.id}>
          <MasterTableCell className="font-medium">
            {orderUnitType.name}
          </MasterTableCell>
          <MasterTableActions
            entity="order-unit-type"
            name={orderUnitType.name}
            onEdit={() => onEdit(orderUnitType.id)}
            onDelete={() => onDelete(orderUnitType.id)}
            isDeleting={isDeleting}
          />
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
