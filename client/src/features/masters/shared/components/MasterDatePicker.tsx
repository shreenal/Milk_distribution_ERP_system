import { CalendarIcon } from "lucide-react";

import { Calendar } from "@/shared/components/ui/calendar";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/shared/components/ui/input-group";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/components/ui/popover";

import {
  formatDateString,
  formatPickerDate,
  parseDateString,
} from "../helpers/date.helper";

interface MasterDatePickerProps {
  id: string;
  /** "YYYY-MM-DD" or "". */
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  disabled?: boolean;
  /** "YYYY-MM-DD": earlier days are not selectable. */
  disabledBefore?: string;
}

export function MasterDatePicker({
  id,
  value,
  onChange,
  ariaLabel,
  placeholder = "Select date",
  disabled = false,
  disabledBefore,
}: MasterDatePickerProps) {
  const before = disabledBefore ? parseDateString(disabledBefore) : undefined;

  return (
    <InputGroup>
      <InputGroupInput
        id={id}
        value={formatPickerDate(value)}
        placeholder={placeholder}
        readOnly
        disabled={disabled}
      />

      <InputGroupAddon align="inline-end">
        <Popover>
          <PopoverTrigger
            render={
              <InputGroupButton
                variant="ghost"
                size="icon-xs"
                aria-label={ariaLabel}
                disabled={disabled}
              >
                <CalendarIcon />
              </InputGroupButton>
            }
          />

          <PopoverContent
            className="w-auto overflow-hidden p-0"
            align="end"
            alignOffset={-8}
            sideOffset={10}
          >
            <Calendar
              mode="single"
              selected={parseDateString(value)}
              disabled={before ? { before } : undefined}
              onSelect={(date) => onChange(formatDateString(date))}
            />
          </PopoverContent>
        </Popover>
      </InputGroupAddon>
    </InputGroup>
  );
}
