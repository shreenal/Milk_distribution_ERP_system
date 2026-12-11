import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "../../shared/components";

import type { ExpenseType } from "../types/expense-types.types";

interface ExpenseTypesTableProps {
  expenseTypes: ExpenseType[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function ExpenseTypesTable({
  expenseTypes,
  onEdit,
  onDelete,
  isDeleting = false,
}: ExpenseTypesTableProps) {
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
      empty={expenseTypes.length === 0}
      emptyMessage="No expense types found"
    >
      {expenseTypes.map((expenseType) => (
        <MasterTableRow key={expenseType.id}>
          <MasterTableCell className="font-medium">
            {expenseType.name}
          </MasterTableCell>

          <MasterTableCell align="center">
            <MasterStatusBadge active={expenseType.is_active} />
          </MasterTableCell>

          <MasterTableActions
            entity="expense-type"
            name={expenseType.name}
            onEdit={() => onEdit(expenseType.id)}
            onDelete={() => onDelete(expenseType.id)}
            isDeleting={isDeleting}
          />
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
