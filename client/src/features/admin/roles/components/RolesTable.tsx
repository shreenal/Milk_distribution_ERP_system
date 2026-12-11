import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "@/features/masters/shared/components";

import { PROTECTED_ROLE_NAMES, type Role } from "../types/roles.types";

interface RolesTableProps {
  roles: Role[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function RolesTable({
  roles,
  onEdit,
  onDelete,
  isDeleting = false,
}: RolesTableProps) {
  return (
    <MasterTable
      headers={[{ label: "Name" }, { label: "Type", align: "center" }]}
      hasActions
      empty={roles.length === 0}
      emptyMessage="No roles found"
    >
      {roles.map((role) => {
        // System roles are used by the access rules: no rename, no delete.
        const isProtected = PROTECTED_ROLE_NAMES.includes(role.name);

        return (
          <MasterTableRow key={role.id}>
            <MasterTableCell className="font-medium">
              {role.name}
            </MasterTableCell>

            <MasterTableCell align="center">
              <MasterStatusBadge
                active={isProtected}
                activeLabel="System"
                inactiveLabel="Custom"
              />
            </MasterTableCell>

            <MasterTableActions
              entity="role"
              name={role.name}
              onEdit={isProtected ? undefined : () => onEdit(role.id)}
              onDelete={isProtected ? undefined : () => onDelete(role.id)}
              isDeleting={isDeleting}
            />
          </MasterTableRow>
        );
      })}
    </MasterTable>
  );
}
