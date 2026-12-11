import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import type { Employee } from "@/features/masters/employees/types/employees.types";

import { DenominationFields } from "./DenominationFields";
import type {
  DirectCollectionDraft,
  DenominationField,
} from "../types/cash-settlement.types";

function collectionAmount(row: DirectCollectionDraft) {
  return (
    row.note2000 * 2000 +
    row.note500 * 500 +
    row.note200 * 200 +
    row.note100 * 100 +
    row.note50 * 50 +
    row.note20 * 20 +
    row.note10 * 10 +
    row.coins
  );
}

type DirectCollectionsSectionProps = {
  rows: DirectCollectionDraft[];
  employees: Employee[];
  editable: boolean;
  isSaving: boolean;
  onAdd: () => void;
  onChange: (draftKey: string, update: Partial<DirectCollectionDraft>) => void;
  onChangeAmount: (
    draftKey: string,
    field: DenominationField,
    value: number,
  ) => void;
  onRemove: (row: DirectCollectionDraft) => void;
  onSave: () => void;
};

export function DirectCollectionsSection({
  rows,
  employees,
  editable,
  isSaving,
  onAdd,
  onChange,
  onChangeAmount,
  onRemove,
  onSave,
}: DirectCollectionsSectionProps) {
  return (
    <section className="space-y-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Direct collections</h3>
          <p className="text-sm text-muted-foreground">
            One cash collection row per employee. All-zero existing rows are
            removed by the backend.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onAdd}
            disabled={!editable}
          >
            <Plus className="mr-1 size-4" />
            Add employee
          </Button>
          <Button
            type="button"
            onClick={onSave}
            disabled={!editable || isSaving}
          >
            {isSaving ? "Saving..." : "Save direct collections"}
          </Button>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No direct collections recorded.
        </p>
      ) : (
        <div className="space-y-4">
          {rows.map((row) => (
            <div className="space-y-3 rounded-md border p-3" key={row.draftKey}>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={row.employeeId > 0 ? String(row.employeeId) : null}
                  onValueChange={(value) =>
                    onChange(row.draftKey, {
                      employeeId: Number(value),
                      employeeName:
                        employees.find(
                          (employee) => employee.id === Number(value),
                        )?.name ?? row.employeeName,
                    })
                  }
                  disabled={!editable || row.id !== undefined}
                >
                  <SelectTrigger className="w-64">
                    <SelectValue placeholder="Select employee" />
                  </SelectTrigger>
                  <SelectContent>
                    {row.employeeId > 0 &&
                      !employees.some(
                        (employee) => employee.id === row.employeeId,
                      ) && (
                        <SelectItem value={String(row.employeeId)}>
                          {row.employeeName} (inactive)
                        </SelectItem>
                      )}
                    {employees.map((employee) => (
                      <SelectItem key={employee.id} value={String(employee.id)}>
                        {employee.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <span className="text-sm text-muted-foreground">
                  Amount: ₹{collectionAmount(row).toFixed(2)}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete direct collection for ${row.employeeName || "employee"}`}
                  disabled={!editable}
                  onClick={() => onRemove(row)}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>

              <DenominationFields
                values={row}
                disabled={!editable}
                idPrefix={`direct-${row.draftKey}`}
                onChange={(field, value) =>
                  onChangeAmount(row.draftKey, field, value)
                }
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
