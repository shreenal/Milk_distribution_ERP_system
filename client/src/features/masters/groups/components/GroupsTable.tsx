import { Settings2 } from "lucide-react";
import { Button } from "@/shared/components/ui/button";

import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "../../shared/components";

import type { Group } from "../types/groups.types";

interface GroupsTableProps {
  groups: Group[];
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  onPriorities: (id: number) => void;
  isDeleting?: boolean;
}

export function GroupsTable({
  groups,
  onEdit,
  onDelete,
  onPriorities,
  isDeleting = false,
}: GroupsTableProps) {
  return (
    <MasterTable
      headers={[
        {
          label: "Name",
        },
        {
          label: "Delivery Session",
        },
        {
          label: "Vehicle",
        },
        {
          label: "Status",
          align: "center",
        },
      ]}
      hasActions
      empty={groups.length === 0}
      emptyMessage="No groups found"
    >
      {groups.map((group) => (
        <MasterTableRow key={group.id}>
          <MasterTableCell className="font-medium">
            {group.name}
          </MasterTableCell>

          <MasterTableCell>
            {/* <Badge variant="secondary">
              {group.delivery_session}
            </Badge> */}
            <MasterStatusBadge label={group.delivery_session} />
          </MasterTableCell>

          <MasterTableCell>
            {group.master_vehicle?.vehicle_number ?? "—"}
          </MasterTableCell>

          <MasterTableCell align="center">
            <MasterStatusBadge active={group.is_active} />
          </MasterTableCell>

          {/* <MasterTableActions>
            <Button
              variant="ghost"
              size="icon-sm"
              title="Edit group"
              aria-label={`Edit ${group.name}`}
              onClick={() => onEdit(group.id)}
            >
              <Edit className="size-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon-sm"
              title="Delete group"
              aria-label={`Delete ${group.name}`}
              onClick={() => onDelete(group.id)}
              disabled={isDeleting}
            >
              <Trash2 className="size-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon-sm"
              title="Configure distributor product priorities"
              aria-label={`Distributor product priorities for ${group.name}`}
              onClick={() => onPriorities(group.id)}
            >
              <Settings2 className="size-4" />
            </Button>
          </MasterTableActions> */}
          <MasterTableActions
            entity="group"
            name={group.name}
            onEdit={() => onEdit(group.id)}
            onDelete={() => onDelete(group.id)}
            isDeleting={isDeleting}
          >
            <Button
              variant="ghost"
              size="icon-sm"
              title="Configure distributor product priorities"
              aria-label={`Distributor product priorities for ${group.name}`}
              onClick={() => onPriorities(group.id)}
            >
              <Settings2 className="size-4" />
            </Button>
          </MasterTableActions>
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
