import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import type { ExpenseType } from "@/features/masters/expense-type/types/expense-types.types";

import type {
  RouteExpenseDraft,
  RouteSettlement,
} from "../types/cash-settlement.types";

type RouteExpensesSectionProps = {
  routes: RouteSettlement[];
  rows: RouteExpenseDraft[];
  expenseTypes: ExpenseType[];
  editable: boolean;
  isSaving: boolean;
  onChange: (draftKey: string, update: Partial<RouteExpenseDraft>) => void;
  onAdd: (sheetId: number) => void;
  onRemove: (draft: RouteExpenseDraft) => void;
  onSave: () => void;
};

export function RouteExpensesSection({
  routes,
  rows,
  expenseTypes,
  editable,
  isSaving,
  onChange,
  onAdd,
  onRemove,
  onSave,
}: RouteExpensesSectionProps) {
  return (
    <section className="space-y-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Route expenses</h3>
          <p className="text-sm text-muted-foreground">
            Expense lines are patched by stable ID. Leaving a line out does not
            delete it.
          </p>
        </div>
        <Button type="button" onClick={onSave} disabled={!editable || isSaving}>
          {isSaving ? "Saving..." : "Save expenses"}
        </Button>
      </div>

      {routes.length === 0 ? (
        <p className="text-sm text-muted-foreground">No routes to display.</p>
      ) : (
        <div className="space-y-4">
          {routes.map((route) => {
            const routeRows = rows.filter(
              (row) => row.sheetId === route.sheetId,
            );

            return (
              <div
                className="space-y-3 rounded-md border p-3"
                key={route.sheetId}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-medium">{route.routeName}</h4>
                    <p className="text-xs text-muted-foreground">
                      Net cash: ₹{route.routeNetCash.toFixed(2)} · Expenses: ₹
                      {route.expenseTotal.toFixed(2)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!editable}
                    onClick={() => onAdd(route.sheetId)}
                  >
                    <Plus className="mr-1 size-4" />
                    Add expense
                  </Button>
                </div>

                {routeRows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No expense lines.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {routeRows.map((row) => (
                      <div
                        className="grid gap-3 rounded-md bg-muted/30 p-3 md:grid-cols-[minmax(0,1fr)_180px_auto] md:items-end"
                        key={row.draftKey}
                      >
                        <div className="space-y-1">
                          <Label>Expense type</Label>
                          <Select
                            value={String(row.expenseTypeId)}
                            onValueChange={(value) =>
                              onChange(row.draftKey, {
                                expenseTypeId: Number(value),
                                expenseTypeName:
                                  expenseTypes.find(
                                    (type) => type.id === Number(value),
                                  )?.name ?? row.expenseTypeName,
                              })
                            }
                            disabled={!editable}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Select expense type" />
                            </SelectTrigger>
                            <SelectContent>
                              {row.expenseTypeId > 0 &&
                                !expenseTypes.some(
                                  (type) => type.id === row.expenseTypeId,
                                ) && (
                                  <SelectItem value={String(row.expenseTypeId)}>
                                    {row.expenseTypeName} (inactive)
                                  </SelectItem>
                                )}
                              {expenseTypes.map((type) => (
                                <SelectItem
                                  key={type.id}
                                  value={String(type.id)}
                                >
                                  {type.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <Label htmlFor={`expense-${row.draftKey}`}>
                            Amount
                          </Label>
                          <Input
                            id={`expense-${row.draftKey}`}
                            type="number"
                            min={0.01}
                            max={10000000}
                            step={0.01}
                            value={row.amount}
                            disabled={!editable}
                            onChange={(event) =>
                              onChange(row.draftKey, {
                                amount: Number(event.target.value),
                              })
                            }
                          />
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete expense from ${route.routeName}`}
                          disabled={!editable}
                          onClick={() => onRemove(row)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
