import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "../../shared/components";

import type { Employee } from "../types/employees.types";

interface EmployeesTableProps {
  employees: Employee[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function EmployeesTable({
  employees,
  onEdit,
  onDelete,
  isDeleting = false,
}: EmployeesTableProps) {
  return (
    <MasterTable
      headers={[
        {
          label: "Name",
          align: "left",
        },
        {
          label: "Contact",
          align: "left",
        },
        {
          label: "Status",
          align: "center",
        },
      ]}
      hasActions
      empty={employees.length === 0}
      emptyMessage="No employees found"
    >
      {employees.map((employee) => (
        <MasterTableRow key={employee.id}>
          <MasterTableCell className="font-medium">
            {employee.name}
          </MasterTableCell>

          <MasterTableCell>{employee.contact ?? "—"}</MasterTableCell>

          <MasterTableCell align="center">
            <MasterStatusBadge active={employee.is_active} />
          </MasterTableCell>

          <MasterTableActions
            entity="employee"
            name={employee.name}
            onEdit={() => onEdit(employee.id)}
            onDelete={() => onDelete(employee.id)}
            isDeleting={isDeleting}
          />
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
