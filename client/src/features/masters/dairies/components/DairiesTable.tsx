import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "../../shared/components";

import type { Dairy } from "../types/dairies.types";

interface DairiesTableProps {
  dairies: Dairy[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function DairiesTable({
  dairies,
  onEdit,
  onDelete,
  isDeleting = false,
}: DairiesTableProps) {
  return (
    <MasterTable
      headers={[
        {
          label: "Name",
        },
        {
          label: "City",
        },
        {
          label: "Status",
          align: "center",
        },
      ]}
      hasActions
      empty={dairies.length === 0}
      emptyMessage="No dairies found"
    >
      {dairies.map((dairy) => (
        <MasterTableRow key={dairy.id}>
          <MasterTableCell className="font-medium">
            {dairy.name}
          </MasterTableCell>

          <MasterTableCell>{dairy.city ?? "—"}</MasterTableCell>

          <MasterTableCell align="center">
            <MasterStatusBadge active={dairy.is_active} />
          </MasterTableCell>

          <MasterTableActions
            entity="dairy"
            name={dairy.name}
            onEdit={() => onEdit(dairy.id)}
            onDelete={() => onDelete(dairy.id)}
            isDeleting={isDeleting}
          />
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
