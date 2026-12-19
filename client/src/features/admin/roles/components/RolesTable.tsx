import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterStatusBadge,
} from "@/features/masters/shared/components";

import type { Role } from "../types/roles.types";

interface RolesTableProps {
  roles: Role[];
}

export function RolesTable({ roles }: RolesTableProps) {
  return (
    <MasterTable
      headers={[{ label: "Name" }, { label: "Type", align: "center" }]}
      empty={roles.length === 0}
      emptyMessage="No roles found"
    >
      {roles.map((role) => {
        const isSystem = role.name === "ADMIN" || role.name === "EMPLOYEE";

        return (
          <MasterTableRow key={role.id}>
            <MasterTableCell className="font-medium">
              {role.name}
            </MasterTableCell>

            <MasterTableCell align="center">
              <MasterStatusBadge
                active={isSystem}
                activeLabel="System"
                inactiveLabel="Legacy"
              />
            </MasterTableCell>
          </MasterTableRow>
        );
      })}
    </MasterTable>
  );
}
