import type { ReactNode } from "react";

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "@/shared/components/ui/field";
import { Switch } from "@/shared/components/ui/switch";

interface MasterActiveFieldProps {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  description?: ReactNode;
  disabled?: boolean;
}

export function MasterActiveField({
  id,
  checked,
  onCheckedChange,
  label = "Active",
  description,
  disabled = false,
}: MasterActiveFieldProps) {
  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>

        {description && <FieldDescription>{description}</FieldDescription>}
      </FieldContent>

      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
      />
    </Field>
  );
}
