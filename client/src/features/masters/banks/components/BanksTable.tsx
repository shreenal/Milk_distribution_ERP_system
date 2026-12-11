import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "../../shared/components";

import type { Bank } from "../types/banks.types";

interface BanksTableProps {
  banks: Bank[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function BanksTable({
  banks,
  onEdit,
  onDelete,
  isDeleting = false,
}: BanksTableProps) {
  return (
    <MasterTable
      headers={[
        {
          label: "Name",
          align: "left",
        },
        {
          label: "Status",
          align: "center",
        },
      ]}
      hasActions
      empty={banks.length === 0}
      emptyMessage="No banks found"
    >
      {banks.map((bank) => (
        <MasterTableRow key={bank.id}>
          <MasterTableCell className="font-medium">{bank.name}</MasterTableCell>

          <MasterTableCell align="center">
            <MasterStatusBadge active={bank.is_active} />
          </MasterTableCell>

          <MasterTableActions
            entity="bank"
            name={bank.name}
            onEdit={() => onEdit(bank.id)}
            onDelete={() => onDelete(bank.id)}
            isDeleting={isDeleting}
          />
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
