import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "../../shared/components";

import type { ProductGroup } from "../types/product-groups.types";

interface ProductGroupsTableProps {
  productGroups: ProductGroup[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function ProductGroupsTable({
  productGroups,
  onEdit,
  onDelete,
  isDeleting = false,
}: ProductGroupsTableProps) {
  return (
    <MasterTable
      headers={[{ label: "Name" }, { label: "Category", align: "center" }]}
      hasActions
      empty={productGroups.length === 0}
      emptyMessage="No product groups found"
    >
      {productGroups.map((productGroup) => (
        <MasterTableRow key={productGroup.id}>
          <MasterTableCell className="font-medium">
            {productGroup.name}
          </MasterTableCell>

          <MasterTableCell align="center">
            {/* <Badge variant="secondary">{productGroup.category}</Badge> */}
            <MasterStatusBadge label={productGroup.category} />
          </MasterTableCell>
          <MasterTableActions
            entity="product-group"
            name={productGroup.name}
            onEdit={() => onEdit(productGroup.id)}
            onDelete={() => onDelete(productGroup.id)}
            isDeleting={isDeleting}
          />
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
