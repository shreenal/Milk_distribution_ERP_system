import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
} from "../../shared/components";

import type { ProductType } from "../types/product-types.types";

interface ProductTypesTableProps {
  productTypes: ProductType[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function ProductTypesTable({
  productTypes,
  onEdit,
  onDelete,
  isDeleting = false,
}: ProductTypesTableProps) {
  return (
    <MasterTable
      headers={[{ label: "Name" }, { label: "Brand" }]}
      hasActions
      empty={productTypes.length === 0}
      emptyMessage="No product types found"
    >
      {productTypes.map((productType) => (
        <MasterTableRow key={productType.id}>
          <MasterTableCell>{productType.name}</MasterTableCell>

          <MasterTableCell>{productType.master_brand.name}</MasterTableCell>
          <MasterTableActions
            entity="product-type"
            name={productType.name}
            onEdit={() => onEdit(productType.id)}
            onDelete={() => onDelete(productType.id)}
            isDeleting={isDeleting}
          />
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
