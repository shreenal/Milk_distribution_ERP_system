import type { CashSubmission } from "../types/cash-settlement.types";

type CashSettlementSubmissionProps = {
  submission: CashSubmission;
};

export function CashSettlementSubmission({
  submission,
}: CashSettlementSubmissionProps) {
  const problems = [
    ...submission.routeMismatches,
    ...submission.depositProblems,
  ];

  return (
    <section
      className={`rounded-lg border p-4 ${
        submission.ready
          ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30"
          : "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">Submission status</h3>
          <p className="text-sm text-muted-foreground">
            {submission.ready
              ? "Cash settlement is ready for submission."
              : "Saved values still have problems that block submission."}
          </p>
        </div>
        <span className="rounded-md border px-2 py-1 text-xs font-semibold">
          {submission.ready ? "Ready" : `${problems.length} problem(s)`}
        </span>
      </div>

      {problems.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          {problems.map((problem, index) => (
            <li key={`${problem}-${index}`}>{problem}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
