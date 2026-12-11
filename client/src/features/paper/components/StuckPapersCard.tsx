import { useId } from "react";

import { Button } from "@/shared/components/ui/button";

import { usePaperStuck } from "../queries/usePaperStuck";
import { formatSaleDate } from "../utils/format";
import { STUCK_AFTER_DAYS } from "../utils/paperRules";
import PaperStatusBadge from "./PaperStatusBadge";

// PA-5.11: papers that are still not finalized well after their sale date, and
// what blocks them (PA-5.10). Shows nothing while loading, on error, or when
// nothing is stuck: it is a convenience, not part of the workflow.
export default function StuckPapersCard({
  onOpen,
}: {
  onOpen: (saleDate: string) => void;
}) {
  const headingId = useId();
  const { data } = usePaperStuck(STUCK_AFTER_DAYS);

  if (!data || data.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="space-y-0.5">
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          Needs attention
        </h2>

        <p className="text-sm text-muted-foreground">
          Papers that are not finalized and whose sale date is more than{" "}
          {STUCK_AFTER_DAYS} {STUCK_AFTER_DAYS === 1 ? "day" : "days"} ago.
        </p>
      </div>

      <ul className="divide-y rounded-xl border">
        {data.map(({ paper, daysOverdue, blockedBy }) => (
          <li
            key={paper.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
          >
            <span className="font-medium">
              {formatSaleDate(paper.sale_date)}
            </span>

            <PaperStatusBadge
              status={paper.status}
              className="h-5 px-2 text-xs"
            />

            <span className="text-xs text-muted-foreground">
              {daysOverdue} days since sale date
            </span>

            {blockedBy && (
              <span className="min-w-0 flex-1 text-sm text-muted-foreground">
                {blockedBy}
              </span>
            )}

            <Button
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={() => onOpen(paper.sale_date)}
            >
              Open
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
