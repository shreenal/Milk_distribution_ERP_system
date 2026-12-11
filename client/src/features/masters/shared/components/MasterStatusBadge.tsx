import type { ComponentProps, ReactNode } from "react";

import { Badge } from "@/shared/components/ui/badge";

type BadgeVariant = ComponentProps<typeof Badge>["variant"];

interface MasterStatusBadgeProps {
  /** true -> highlighted badge, false -> muted badge. */
  active?: boolean;
  /** Overrides the text for both states. */
  label?: ReactNode;
  activeLabel?: ReactNode;
  inactiveLabel?: ReactNode;
  /** Explicit variant; wins over `active`. */
  variant?: BadgeVariant;
  icon?: ReactNode;
}

export function MasterStatusBadge({
  active = false,
  label,
  activeLabel = "Active",
  inactiveLabel = "Inactive",
  variant,
  icon,
}: MasterStatusBadgeProps) {
  return (
    <Badge variant={variant ?? (active ? "default" : "secondary")}>
      {icon}
      {label ?? (active ? activeLabel : inactiveLabel)}
    </Badge>
  );
}
