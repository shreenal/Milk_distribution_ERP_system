import type { ComponentProps } from "react";
import { Plus } from "lucide-react";

import { Button } from "@/shared/components/ui/button";

interface MasterAddButtonProps {
  label: string;
  onClick: () => void;
  /** Pages use "default", section headers use "sm". */
  size?: ComponentProps<typeof Button>["size"];
  disabled?: boolean;
}

export function MasterAddButton({
  label,
  onClick,
  size = "default",
  disabled = false,
}: MasterAddButtonProps) {
  return (
    <Button size={size} onClick={onClick} disabled={disabled}>
      <Plus className="mr-2 size-4" />
      {label}
    </Button>
  );
}
