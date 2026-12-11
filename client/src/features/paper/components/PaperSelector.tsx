import { CalendarDays } from "lucide-react";
import { useState } from "react";

import { Button, buttonVariants } from "@/shared/components/ui/button";
import { Calendar } from "@/shared/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/components/ui/popover";
import { cn } from "@/lib/utils";

import { usePaperContext } from "../context/PaperContext";
import { toDate, toDateKey } from "../utils/date";
import { formatSaleDate } from "../utils/format";

// Every segment is the same quiet text on a recessed track; the chosen one is
// lifted out of it with a raised surface, a visible outline (3:1 against the
// track, so it never depends on a faint tint) and heavier text. This is a
// selection control, so it never uses the solid fill reserved for actions that
// change a paper, and it never looks like a status badge or a link.
const SEGMENT = "h-8 px-3 text-foreground";
const SEGMENT_SELECTED =
  "bg-background font-semibold shadow-sm ring-1 ring-foreground/60 hover:bg-background";

// Picks which paper is on screen.
export default function PaperSelector() {
  const { selectedSaleDate, selectDate, current, isLoading } =
    usePaperContext();

  const [open, setOpen] = useState(false);

  // The two papers alive right now. "delivery" is being completed today,
  // "ordering" is being ordered today for tomorrow.
  const quickDates = current
    ? [
        { label: "Today", date: current.dates.delivery },
        { label: "Tomorrow", date: current.dates.ordering },
      ]
    : [];

  // A date picked from the calendar that is neither shortcut.
  const otherDateSelected =
    selectedSaleDate !== null &&
    !quickDates.some(({ date }) => date === selectedSaleDate);

  async function handleSelect(date: Date | undefined) {
    if (!date) {
      return;
    }

    await selectDate(toDateKey(date));
    setOpen(false);
  }

  return (
    <div
      role="group"
      aria-label="Paper date"
      className="inline-flex items-center gap-1 rounded-lg border bg-muted p-1"
    >
      {quickDates.map(({ label, date }) => {
        const selected = selectedSaleDate === date;

        return (
          <Button
            key={label}
            size="sm"
            variant="ghost"
            aria-pressed={selected}
            disabled={isLoading}
            className={cn(SEGMENT, selected && SEGMENT_SELECTED)}
            onClick={() => {
              void selectDate(date);
            }}
          >
            {label}
          </Button>
        );
      })}

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              aria-label="Choose paper date"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                SEGMENT,
                "gap-2",
                otherDateSelected && SEGMENT_SELECTED,
              )}
              disabled={isLoading}
            />
          }
        >
          <CalendarDays className="size-4" aria-hidden="true" />

          <span>
            {otherDateSelected && selectedSaleDate
              ? formatSaleDate(selectedSaleDate)
              : "Other date"}
          </span>
        </PopoverTrigger>

        <PopoverContent align="end" className="w-auto p-0">
          <Calendar
            mode="single"
            selected={selectedSaleDate ? toDate(selectedSaleDate) : undefined}
            onSelect={handleSelect}
            disabled={isLoading}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
