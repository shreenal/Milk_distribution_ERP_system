import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "@/features/masters/shared/components";

import type { User } from "../types/users.types";

interface UsersTableProps {
  users: User[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function UsersTable({
  users,
  onEdit,
  onDelete,
  isDeleting = false,
}: UsersTableProps) {
  return (
    <MasterTable
      headers={[
        { label: "Username" },
        { label: "Name" },
        { label: "Email" },
        { label: "Role" },
        { label: "Status", align: "center" },
      ]}
      hasActions
      empty={users.length === 0}
      emptyMessage="No users found"
    >
      {users.map((user) => (
        <MasterTableRow key={user.id}>
          <MasterTableCell className="font-medium">
            {user.username}
          </MasterTableCell>

          <MasterTableCell>
            {user.first_name} {user.last_name}
          </MasterTableCell>

          <MasterTableCell>{user.email}</MasterTableCell>

          <MasterTableCell>
            <MasterStatusBadge label={user.role.name} />
          </MasterTableCell>

          <MasterTableCell align="center">
            <MasterStatusBadge active={user.is_active} />
          </MasterTableCell>

          <MasterTableActions
            entity="user"
            name={user.username}
            onEdit={() => onEdit(user.id)}
            onDelete={() => onDelete(user.id)}
            isDeleting={isDeleting}
          />
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
