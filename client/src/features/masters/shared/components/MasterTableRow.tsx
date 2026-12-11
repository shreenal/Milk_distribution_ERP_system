import type { ReactNode } from "react";

import { TableRow } from "@/shared/components/ui/table";

interface MasterTableRowProps {
  children: ReactNode;
  className?: string;
}

export function MasterTableRow({ children, className }: MasterTableRowProps) {
  return <TableRow className={className}>{children}</TableRow>;
}
