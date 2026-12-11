import type { ReactNode } from "react";
import { Pencil, Trash2 } from "lucide-react";

import { Button } from "@/shared/components/ui/button";

import { MasterTableCell } from "./MasterTableCell";

interface MasterTableActionsProps {
  /** Lower-case singular noun used in tooltips, e.g. "bank". */
  entity?: string;
  /** Specific record name used in aria-labels, e.g. the bank's name. */
  name?: string;
  onEdit?: () => void;
  onDelete?: () => void;
  isEditDisabled?: boolean;
  isDeleting?: boolean;
  /** Extra actions (configure, activate/deactivate...) shown before Edit/Delete. */
  children?: ReactNode;
  className?: string;
}

export function MasterTableActions({
  entity = "item",
  name,
  onEdit,
  onDelete,
  isEditDisabled = false,
  isDeleting = false,
  children,
  className,
}: MasterTableActionsProps) {
  const label = name ?? entity;

  return (
    <MasterTableCell align="center" className={className}>
      <div className="flex items-center justify-center gap-2">
        {children}

        {onEdit && (
          <Button
            variant="ghost"
            size="icon-sm"
            title={`Edit ${entity}`}
            aria-label={`Edit ${label}`}
            onClick={onEdit}
            disabled={isEditDisabled}
          >
            <Pencil className="size-4" />
          </Button>
        )}

        {onDelete && (
          <Button
            variant="ghost"
            size="icon-sm"
            title={`Delete ${entity}`}
            aria-label={`Delete ${label}`}
            onClick={onDelete}
            disabled={isDeleting}
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </div>
    </MasterTableCell>
  );
}
