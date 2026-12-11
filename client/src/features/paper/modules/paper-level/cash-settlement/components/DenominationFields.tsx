import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";

import {
  DENOMINATION_FIELDS,
  type DenominationField,
  type DenominationValues,
} from "../types/cash-settlement.types";

type DenominationFieldsProps = {
  values: DenominationValues;
  disabled: boolean;
  idPrefix: string;
  onChange: (field: DenominationField, value: number) => void;
};

export function DenominationFields({
  values,
  disabled,
  idPrefix,
  onChange,
}: DenominationFieldsProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {DENOMINATION_FIELDS.map((field) => (
        <div className="space-y-1" key={field.key}>
          <Label htmlFor={`${idPrefix}-${field.key}`}>{field.label}</Label>
          <Input
            id={`${idPrefix}-${field.key}`}
            type="number"
            min={0}
            max={100000}
            step={field.isCount ? 1 : 0.01}
            value={values[field.key]}
            disabled={disabled}
            onChange={(event) => {
              const value = Number(event.target.value);

              if (!Number.isFinite(value) || value < 0 || value > 100000) {
                return;
              }

              if (field.isCount && !Number.isInteger(value)) {
                return;
              }

              onChange(field.key, value);
            }}
          />
        </div>
      ))}
    </div>
  );
}
