import { useId } from "react";

import type { CurrentPapersResponse } from "../types/paper.types";
import BackfillPaperCard from "./BackfillPaperCard";
import GeneratePaperCard from "./GeneratePaperCard";
import InlineNotice from "./InlineNotice";
import PaperError from "./PaperError";

type PaperManagementProps = {
  current: CurrentPapersResponse | null;
  missingPastDate: string | null;
  isAdmin: boolean;
  // A failed generate / backfill is reported here when it is the one the
  // person just ran; when the selected date has no paper, the empty state
  // above reports it instead.
  showError: boolean;
};

// Global scope: creating papers. It is its own section, set apart from the
// selected paper's work (a rule, a larger gap, outline buttons instead of the
// paper's solid commit action) and says so, with a stable structure (rows
// change content, they do not appear or disappear).
export default function PaperManagement({
  current,
  missingPastDate,
  isAdmin,
  showError,
}: PaperManagementProps) {
  const headingId = useId();

  if (current === null) {
    return null;
  }

  return (
    <section aria-labelledby={headingId} className="space-y-4 border-t pt-8">
      <div className="space-y-0.5">
        <h2 id={headingId} className="text-base font-semibold">
          Create papers
        </h2>

        <p className="text-sm text-muted-foreground">
          Applies to all papers, not to the one selected above. A new paper
          opens here once it is created.
        </p>
      </div>

      {showError && <PaperError scopes={["create"]} />}

      <div className="space-y-3">
        <GeneratePaperCard
          orderingDate={current.dates.ordering}
          exists={current.ordering !== null}
        />

        {isAdmin ? (
          <BackfillPaperCard
            current={current}
            missingPastDate={missingPastDate}
          />
        ) : (
          current.delivery === null && (
            <InlineNotice>
              There is no paper for today's deliveries. An admin must generate
              it.
            </InlineNotice>
          )
        )}
      </div>
    </section>
  );
}
