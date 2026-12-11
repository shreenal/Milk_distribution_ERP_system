import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import type { Bank } from "@/features/masters/banks/types/banks.types";

import { DenominationFields } from "./DenominationFields";
import type {
  BankDepositDraft,
  DenominationField,
} from "../types/cash-settlement.types";

function depositAmount(row: BankDepositDraft) {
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

type BankDepositsSectionProps = {
  rows: BankDepositDraft[];
  banks: Bank[];
  editable: boolean;
  isSaving: boolean;
  onAdd: () => void;
  onChange: (draftKey: string, update: Partial<BankDepositDraft>) => void;
  onChangeAmount: (
    draftKey: string,
    field: DenominationField,
    value: number,
  ) => void;
  onRemove: (row: BankDepositDraft) => void;
  onSave: () => void;
};

export function BankDepositsSection({
  rows,
  banks,
  editable,
  isSaving,
  onAdd,
  onChange,
  onChangeAmount,
  onRemove,
  onSave,
}: BankDepositsSectionProps) {
  return (
    <section className="space-y-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Bank deposits</h3>
          <p className="text-sm text-muted-foreground">
            Deposits may be saved before they reconcile; excess cash is shown in
            the submission warnings.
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
            Add deposit
          </Button>
          <Button
            type="button"
            onClick={onSave}
            disabled={!editable || isSaving}
          >
            {isSaving ? "Saving..." : "Save bank deposits"}
          </Button>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No bank deposits recorded.
        </p>
      ) : (
        <div className="space-y-4">
          {rows.map((row) => (
            <div className="space-y-3 rounded-md border p-3" key={row.draftKey}>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={row.bankId > 0 ? String(row.bankId) : null}
                  onValueChange={(value) =>
                    onChange(row.draftKey, {
                      bankId: Number(value),
                      bankName:
                        banks.find((bank) => bank.id === Number(value))?.name ??
                        row.bankName,
                    })
                  }
                  disabled={!editable}
                >
                  <SelectTrigger className="w-64">
                    <SelectValue placeholder="Select bank" />
                  </SelectTrigger>
                  <SelectContent>
                    {row.bankId > 0 &&
                      !banks.some((bank) => bank.id === row.bankId) && (
                        <SelectItem value={String(row.bankId)}>
                          {row.bankName} (inactive)
                        </SelectItem>
                      )}
                    {banks.map((bank) => (
                      <SelectItem key={bank.id} value={String(bank.id)}>
                        {bank.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete deposit for ${row.bankName || "bank"}`}
                  disabled={!editable}
                  onClick={() => onRemove(row)}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>

              <DenominationFields
                values={row}
                disabled={!editable}
                idPrefix={`deposit-${row.draftKey}`}
                onChange={(field, value) =>
                  onChangeAmount(row.draftKey, field, value)
                }
              />
              <p className="text-right font-mono text-sm text-muted-foreground">
                Amount: ₹{depositAmount(row).toFixed(2)}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
