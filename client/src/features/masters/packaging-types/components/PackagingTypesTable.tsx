import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
} from "../../shared/components";

import type { PackagingType } from "../types/packaging-types.types";

interface PackagingTypesTableProps {
  packagingTypes: PackagingType[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function PackagingTypesTable({
  packagingTypes,
  onEdit,
  onDelete,
  isDeleting = false,
}: PackagingTypesTableProps) {
  return (
    <MasterTable
      headers={[{ label: "Name" }]}
      hasActions
      empty={packagingTypes.length === 0}
      emptyMessage="No packaging types found"
    >
      {packagingTypes.map((packagingType) => (
        <MasterTableRow key={packagingType.id}>
          <MasterTableCell className="font-medium">
            {packagingType.name}
          </MasterTableCell>
          <MasterTableActions
            entity="packaging-type"
            name={packagingType.name}
            onEdit={() => onEdit(packagingType.id)}
            onDelete={() => onDelete(packagingType.id)}
            isDeleting={isDeleting}
          />
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
