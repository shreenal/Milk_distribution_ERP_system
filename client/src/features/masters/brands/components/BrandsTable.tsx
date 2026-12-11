import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "../../shared/components";

import type { Brand } from "../types/brands.types";

interface BrandsTableProps {
  brands: Brand[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function BrandsTable({
  brands,
  onEdit,
  onDelete,
  isDeleting = false,
}: BrandsTableProps) {
  return (
    <MasterTable
      headers={[
        { label: "Name" },
        { label: "Dairy" },
        { label: "Gatepass Policy" },
        { label: "Status", align: "center" },
      ]}
      hasActions
      empty={brands.length === 0}
      emptyMessage="No brands found"
    >
      {brands.map((brand) => (
        <MasterTableRow key={brand.id}>
          <MasterTableCell className="font-medium">
            {brand.name}
          </MasterTableCell>

          <MasterTableCell>
            {brand.master_dairy?.name ?? brand.dairy_id}
          </MasterTableCell>

          <MasterTableCell>{brand.gatepass_date_policy}</MasterTableCell>

          <MasterTableCell align="center">
            <MasterStatusBadge active={brand.is_active} />
          </MasterTableCell>
          <MasterTableActions
            entity="brand"
            name={brand.name}
            onEdit={() => onEdit(brand.id)}
            onDelete={() => onDelete(brand.id)}
            isDeleting={isDeleting}
          />
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
