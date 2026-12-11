import type { ReactNode } from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";

import { MasterEmptyState } from "./MasterEmptyState";

export type MasterTableColumn = {
  label: ReactNode;
  align?: "left" | "center" | "right";
  className?: string;
};

interface MasterTableProps {
  headers: MasterTableColumn[];
  children: ReactNode;
  /** Appends the standard centered "Actions" column. Pair with MasterTableActions. */
  hasActions?: boolean;
  empty?: boolean;
  emptyMessage?: string;
}

const alignmentClasses = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

const actionsColumn: MasterTableColumn = {
  label: "Actions",
  align: "center",
  className: "w-[140px]",
};

export function MasterTable({
  headers,
  children,
  hasActions = false,
  empty = false,
  emptyMessage = "No records found.",
}: MasterTableProps) {
  const columns = hasActions ? [...headers, actionsColumn] : headers;

  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted hover:bg-muted">
            {columns.map((column, index) => (
              <TableHead
                key={index}
                className={`h-auto px-4 py-3 ${
                  alignmentClasses[column.align ?? "left"]
                } ${column.className ?? ""}`}
              >
                {column.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>

        <TableBody>
          {empty ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={columns.length} className="p-0">
                <MasterEmptyState description={emptyMessage} />
              </TableCell>
            </TableRow>
          ) : (
            children
          )}
        </TableBody>
      </Table>
    </div>
  );
}
