import { Settings2 } from "lucide-react";

import { Button } from "@/shared/components/ui/button";

import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterStatusBadge,
} from "../../shared/components";

import type { TrayType } from "../types/trays.types";

interface TraysTableProps {
  trays: TrayType[];
  onEdit: (id: number) => void;
  onConfigure: (id: number) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export function TraysTable({
  trays,
  onEdit,
  onConfigure,
  onDelete,
  isDeleting = false,
}: TraysTableProps) {
  return (
    <MasterTable
      headers={[
        { label: "Brand" },
        { label: "Color" },
        { label: "Description" },
        { label: "Status", align: "center" },
      ]}
      hasActions
      empty={trays.length === 0}
      emptyMessage="No tray types found"
    >
      {trays.map((tray) => (
        <MasterTableRow key={tray.id}>
          <MasterTableCell>{tray.master_brand.name}</MasterTableCell>

          <MasterTableCell className="font-medium">
            {tray.color}
          </MasterTableCell>

          <MasterTableCell className="text-muted-foreground">
            {tray.description || "—"}
          </MasterTableCell>

          <MasterTableCell align="center">
            <MasterStatusBadge active={tray.is_active} />
          </MasterTableCell>

          {/* <MasterTableActions>
            <Button
              variant="ghost"
              size="icon-sm"
              title="Configure tray type"
              aria-label={`Configure ${tray.color}`}
              onClick={() => onConfigure(tray.id)}
            >
              <Settings2 className="size-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon-sm"
              title="Edit tray type"
              aria-label={`Edit ${tray.color}`}
              onClick={() => onEdit(tray.id)}
            >
              <Edit className="size-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon-sm"
              title="Delete tray type"
              aria-label={`Delete ${tray.color}`}
              onClick={() => onDelete(tray.id)}
              disabled={isDeleting}
            >
              <Trash2 className="size-4" />
            </Button>
          </MasterTableActions> */}
          <MasterTableActions
            entity="tray"
            name={tray.color}
            onEdit={() => onEdit(tray.id)}
            onDelete={() => onDelete(tray.id)}
            isDeleting={isDeleting}
          >
            <Button
              variant="ghost"
              size="icon-sm"
              title="Configure tray type"
              aria-label={`Configure ${tray.color}`}
              onClick={() => onConfigure(tray.id)}
            >
              <Settings2 className="size-4" />
            </Button>
          </MasterTableActions>
        </MasterTableRow>
      ))}
    </MasterTable>
  );
}
