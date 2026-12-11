import { useId, useState, type ReactNode } from "react";
import { FileX2 } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/shared/components/ui/empty";

import { usePaperContext } from "../context/PaperContext";
import type { CurrentPapersResponse } from "../types/paper.types";
import { addDaysIso } from "../utils/date";
import { formatSaleDate } from "../utils/format";
import { MAX_BACKFILL_DAYS } from "../utils/paperRules";
import PaperError from "./PaperError";
import ReasonPrompt from "./ReasonPrompt";

type MissingPaperProps = {
  // The selected date, or null when no date is selected at all.
  saleDate: string | null;
  current: CurrentPapersResponse | null;
  isAdmin: boolean;
};

// The selected date has no paper. The way out is offered right here, for the
// date on screen, instead of in a form at the bottom of the page:
//   - tomorrow's paper: generate it (any role; the server decides).
//   - a past date, ADMIN: backfill it with a reason (PA-4.8), up to the limit.
//   - anything else: say why it cannot be created and who can.
export default function MissingPaper({
  saleDate,
  current,
  isAdmin,
}: MissingPaperProps) {
  const headingId = useId();
  const { isLoading, createPaper } = usePaperContext();
  const [reason, setReason] = useState("");

  if (saleDate === null) {
    return (
      <Shell
        headingId={headingId}
        title="No paper selected"
        text="Choose a date above to open its paper."
      />
    );
  }

  const orderingDate = current?.dates.ordering ?? null;

  const isOrderingDate = orderingDate !== null && saleDate === orderingDate;
  const isPastDate = orderingDate !== null && saleDate < orderingDate;
  const withinBackfillWindow =
    orderingDate !== null &&
    saleDate >= addDaysIso(orderingDate, -MAX_BACKFILL_DAYS);

  let text: string;
  let action: ReactNode = null;

  if (isOrderingDate) {
    text = "Papers can only be generated for the current business day.";
    action = (
      <Button
        size="lg"
        disabled={isLoading}
        onClick={() => {
          void createPaper();
        }}
      >
        Generate paper
      </Button>
    );
  } else if (isPastDate && isAdmin && withinBackfillWindow) {
    text = `This paper was missed. Only an admin can create it, with a reason, up to ${MAX_BACKFILL_DAYS} days back.`;
    action = (
      <div className="w-full text-left">
        <ReasonPrompt
          label="Reason for generating this past paper (required)"
          confirmLabel="Generate past paper"
          disabled={isLoading}
          value={reason}
          onChange={setReason}
          onConfirm={async (confirmed) => {
            if (await createPaper(saleDate, confirmed)) {
              setReason("");
            }
          }}
        />
      </div>
    );
  } else if (isPastDate && isAdmin) {
    text = `Past papers can only be generated up to ${MAX_BACKFILL_DAYS} days back.`;
  } else if (isPastDate) {
    text = "This paper was missed. Ask an admin to create it.";
  } else {
    text =
      "Papers can only be generated for the current business day. Choose another date above.";
  }

  return (
    <Shell
      headingId={headingId}
      title={`No paper for ${formatSaleDate(saleDate)}`}
      text={text}
    >
      {action}
    </Shell>
  );
}

function Shell({
  headingId,
  title,
  text,
  children,
}: {
  headingId: string;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <Empty role="region" aria-labelledby={headingId} className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileX2 aria-hidden="true" />
        </EmptyMedia>

        <EmptyTitle>
          <h2 id={headingId}>{title}</h2>
        </EmptyTitle>

        <EmptyDescription>{text}</EmptyDescription>
      </EmptyHeader>

      {/* Failed generate / backfill from the empty state or from the global
          "Create papers" section below. */}
      <EmptyContent>
        <PaperError scopes={["create"]} className="w-full text-left" />

        {children}
      </EmptyContent>
    </Empty>
  );
}
