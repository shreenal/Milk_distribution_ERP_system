import { useId } from "react";

import { Badge } from "@/shared/components/ui/badge";

import { usePaperProgress } from "../queries/usePaperProgress";
import { formatDateTime } from "../utils/format";
import { SESSION_LABEL } from "../utils/paperStatus";

function SavedAt({ at }: { at: string | null }) {
  return at ? (
    <span className="text-emerald-700 dark:text-emerald-300">
      {formatDateTime(at)}
    </span>
  ) : (
    <span className="text-muted-foreground">Not saved</span>
  );
}

// PA-5.9: what has been saved so far, per step and per route. Counts and
// times only (no money). Shows nothing while loading or if the call fails:
// it is a convenience, not part of the workflow.
export default function PaperProgressCard({ paperId }: { paperId: number }) {
  const headingId = useId();
  const { data } = usePaperProgress(paperId);

  if (!data) {
    return null;
  }

  const { totals } = data;
  const active = totals.sheets - totals.noOperation;

  const steps = [
    { label: "Orders saved", value: totals.orderItemsSaved },
    { label: "Morning entry", value: totals.morningEntrySaved },
    { label: "Client trays", value: totals.clientTraysSaved },
    { label: "Collections", value: totals.collectionsSaved },
  ];

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="space-y-0.5">
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          Progress
        </h2>

        <p className="text-sm text-muted-foreground">
          Routes with something saved, out of {active} with business
          {totals.noOperation > 0 && ` (${totals.noOperation} no operation)`}.
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {steps.map((step) => (
          <div key={step.label} className="rounded-xl border p-3">
            <dt className="text-xs text-muted-foreground">{step.label}</dt>

            <dd className="text-lg font-semibold">
              {step.value}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                / {active}
              </span>
            </dd>
          </div>
        ))}
      </dl>

      {data.sheets.length > 0 && (
        <details className="group">
          <summary className="min-h-9 cursor-pointer text-sm font-medium">
            Progress by route
          </summary>

          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4 font-medium">Route</th>
                  <th className="py-2 pr-4 font-medium">Orders</th>
                  <th className="py-2 pr-4 font-medium">Morning entry</th>
                  <th className="py-2 pr-4 font-medium">Client trays</th>
                  <th className="py-2 font-medium">Collections</th>
                </tr>
              </thead>

              <tbody>
                {data.sheets.map((sheet) => (
                  <tr key={sheet.sheetId} className="border-t align-top">
                    <td className="py-2 pr-4">
                      <span className="font-medium">{sheet.groupName}</span>{" "}
                      <span className="text-muted-foreground">
                        {SESSION_LABEL[sheet.deliverySession]}
                      </span>
                      {!sheet.groupActive && (
                        <Badge variant="outline" className="ml-2">
                          Inactive
                        </Badge>
                      )}
                    </td>

                    {sheet.noOperation ? (
                      <td colSpan={4} className="py-2">
                        <Badge variant="secondary">No operation</Badge>
                      </td>
                    ) : (
                      <>
                        <td className="py-2 pr-4">
                          {sheet.orderLines} lines ·{" "}
                          <SavedAt at={sheet.orderItemsSavedAt} />
                        </td>
                        <td className="py-2 pr-4">
                          <SavedAt at={sheet.morningEntrySavedAt} />
                        </td>
                        <td className="py-2 pr-4">
                          <SavedAt at={sheet.clientTraysSavedAt} />
                        </td>
                        <td className="py-2">
                          <SavedAt at={sheet.collectionsSavedAt} />
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
