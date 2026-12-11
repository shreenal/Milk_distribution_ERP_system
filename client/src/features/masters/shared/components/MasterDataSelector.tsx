import type { ReactNode } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";

import { MasterField } from "./MasterField";

const NONE_VALUE = "__none__";

interface MasterDataSelectorProps<T> {
  id?: string;
  label: string;
  placeholder: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  options: T[];
  isLoading: boolean;
  disabled?: boolean;
  error?: string;
  description?: ReactNode;
  required?: boolean;
  /** Adds an entry that clears the value (onChange(undefined)), e.g. "No vehicle". */
  noneLabel?: string;
  getOptionLabel: (option: T) => string;
  getOptionValue: (option: T) => number;
}

export function MasterDataSelector<T>({
  id,
  label,
  placeholder,
  value,
  onChange,
  options,
  isLoading,
  disabled = false,
  error,
  description,
  required = false,
  noneLabel,
  getOptionLabel,
  getOptionValue,
}: MasterDataSelectorProps<T>) {
  const items = [
    ...(noneLabel ? [{ value: NONE_VALUE, label: noneLabel }] : []),
    ...options.map((option) => ({
      value: String(getOptionValue(option)),
      label: getOptionLabel(option),
    })),
  ];

  const selected =
    value !== undefined ? String(value) : noneLabel ? NONE_VALUE : "";

  return (
    <MasterField
      label={label}
      htmlFor={id}
      required={required}
      description={description}
      error={error}
    >
      <Select
        items={items}
        value={selected}
        onValueChange={(next) =>
          onChange(next && next !== NONE_VALUE ? Number(next) : undefined)
        }
        disabled={isLoading || disabled}
      >
        <SelectTrigger
          id={id}
          className="w-full"
          aria-invalid={error ? true : undefined}
        >
          <SelectValue placeholder={isLoading ? "Loading..." : placeholder} />
        </SelectTrigger>

        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </MasterField>
  );
}
