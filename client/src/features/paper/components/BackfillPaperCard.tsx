import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";

import { Button, buttonVariants } from "@/shared/components/ui/button";
import { Calendar } from "@/shared/components/ui/calendar";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/shared/components/ui/item";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/components/ui/popover";
import { cn } from "@/lib/utils";

import { usePaperContext } from "../context/PaperContext";
import type { CurrentPapersResponse } from "../types/paper.types";
import { addDaysIso, toDate, toDateKey } from "../utils/date";
import { formatSaleDate } from "../utils/format";
import { MAX_BACKFILL_DAYS } from "../utils/paperRules";
import ReasonPrompt from "./ReasonPrompt";

type BackfillPaperCardProps = {
  current: CurrentPapersResponse;
  // The selected date, when it is a past date that has no paper.
  missingPastDate: string | null;
};

// PA-4.8: a past paper is created by an ADMIN, with a reason. The form is
// collapsed behind a button so this row has a fixed height; it opens by
// itself when today's paper was never generated. A missing past date that is
// selected is resolved in the empty state above instead, so this form closes
// then rather than appearing twice.
export default function BackfillPaperCard({
  current,
  missingPastDate,
}: BackfillPaperCardProps) {
  const { selectedPaperId, selectedPaper, isLoading, createPaper } =
    usePaperContext();

  const [backfillDate, setBackfillDate] = useState("");
  const [backfillReason, setBackfillReason] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const deliveryMissing = current.delivery === null;

  // Default the date to the one the person is looking at, else to today's
  // delivery paper.
  useEffect(() => {
    setBackfillDate(missingPastDate ?? current.dates.delivery);
  }, [missingPastDate, current.dates.delivery]);

  useEffect(() => {
    if (missingPastDate !== null) {
      setFormOpen(false);
    } else if (deliveryMissing) {
      setFormOpen(true);
    }
  }, [missingPastDate, deliveryMissing]);

  // Start fresh whenever the paper on screen changes.
  useEffect(() => {
    setBackfillReason("");
  }, [selectedPaperId, selectedPaper?.status]);

  return (
    <div className="space-y-3">
      <Item variant="outline">
        <ItemContent>
          <ItemTitle>
            {deliveryMissing
              ? `Today’s paper · ${formatSaleDate(current.dates.delivery)}`
              : "Past paper"}
          </ItemTitle>

          <ItemDescription className="line-clamp-none">
            {missingPastDate !== null
              ? `No paper exists for ${formatSaleDate(missingPastDate)}. Create it with the form above.`
              : deliveryMissing
                ? "This paper was never generated. Only an admin can create it, with a reason."
                : `Create a paper that was missed. Admin only, up to ${MAX_BACKFILL_DAYS} days back, with a reason.`}
          </ItemDescription>
        </ItemContent>

        {!formOpen && missingPastDate === null && (
          <ItemActions>
            <Button variant="outline" onClick={() => setFormOpen(true)}>
              Generate past paper
            </Button>
          </ItemActions>
        )}
      </Item>

      {formOpen && missingPastDate === null && (
        <ReasonPrompt
          label="Reason for generating this past paper (required)"
          confirmLabel="Generate past paper"
          disabled={isLoading}
          confirmDisabled={backfillDate === ""}
          value={backfillReason}
          onChange={setBackfillReason}
          onCancel={() => setFormOpen(false)}
          onConfirm={async (reason) => {
            if (await createPaper(backfillDate, reason)) {
              setBackfillReason("");
            }
          }}
        >
          <div className="space-y-2">
            <p className="text-sm font-medium">Sale date</p>

            <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
              <PopoverTrigger
                render={
                  <button
                    type="button"
                    className={cn(
                      buttonVariants({
                        variant: "outline",
                        className:
                          "h-9 min-w-56 justify-between border-border/60 bg-transparent",
                      }),
                    )}
                    disabled={isLoading}
                  />
                }
              >
                <span>
                  {backfillDate
                    ? formatSaleDate(backfillDate)
                    : "Select paper date"}
                </span>

                <CalendarDays className="size-4 text-muted-foreground" />
              </PopoverTrigger>

              <PopoverContent align="start" className="w-auto p-0">
                <Calendar
                  mode="single"
                  selected={backfillDate ? toDate(backfillDate) : undefined}
                  onSelect={(date) => {
                    if (!date) return;

                    setBackfillDate(toDateKey(date));
                    setCalendarOpen(false);
                  }}
                  disabled={(date) => {
                    const key = toDateKey(date);

                    return (
                      isLoading ||
                      key <
                        addDaysIso(
                          current.dates.ordering,
                          -MAX_BACKFILL_DAYS,
                        ) ||
                      key > current.dates.delivery
                    );
                  }}
                />
              </PopoverContent>
            </Popover>
          </div>
        </ReasonPrompt>
      )}
    </div>
  );
}
