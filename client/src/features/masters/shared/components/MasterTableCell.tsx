import type { ReactNode } from "react";

import { TableCell } from "@/shared/components/ui/table";

interface MasterTableCellProps {
  children: ReactNode;
  className?: string;
  align?: "left" | "center" | "right";
  colSpan?: number;
}

const alignmentClasses = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

export function MasterTableCell({
  children,
  className,
  align = "left",
  colSpan,
}: MasterTableCellProps) {
  return (
    <TableCell
      colSpan={colSpan}
      className={`px-4 py-3 whitespace-normal ${alignmentClasses[align]} ${
        className ?? ""
      }`}
    >
      {children}
    </TableCell>
  );
}
