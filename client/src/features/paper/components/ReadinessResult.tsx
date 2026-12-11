import { ArrowRight, CircleAlert } from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "@/shared/components/ui/badge";
import { buttonVariants } from "@/shared/components/ui/button";

import { usePaperContext } from "../context/PaperContext";
import type {
  PaperModuleKey,
  PaperProblemItem,
  PaperReadiness,
  PaperReadinessAction,
} from "../types/paper.types";
import { extractErrorMessage } from "../utils/error";
import { formatTime } from "../utils/format";
import InlineNotice from "./InlineNotice";

const READINESS_ACTION_LABEL: Record<PaperReadinessAction, string> = {
  SUBMIT_NIGHT: "submit the night session",
  SUBMIT_MORNING: "submit the morning session",
  FINALIZE: "finalize the paper",
};

// `href` null: the problem belongs to the paper itself, there is no page.
const MODULE_META: Record<
  PaperModuleKey,
  { label: string; href: string | null }
> = {
  PAPER: { label: "Paper", href: null },
  ORDERS: { label: "Orders", href: "/paper/orders" },
  COLLECTIONS: { label: "Collections", href: "/paper/collections" },
  VEHICLE_ALLOCATION: {
    label: "Vehicle Allocation",
    href: "/paper/vehicle-allocation",
  },
  PURCHASE: { label: "Purchase", href: "/paper/purchase" },
  DAIRY_TRAYS: { label: "Dairy Trays", href: "/paper/dairy-trays" },
  DISTRIBUTOR_TRANSFER: {
    label: "Distributor Transfer",
    href: "/paper/distributor-transfer",
  },
  CASH_SETTLEMENT: {
    label: "Cash Settlement",
    href: "/paper/cash-settlement",
  },
};

// PA-19.6: problems grouped by the module that has to fix them. "Open module"
// selects the first route named in the group (sheet-level modules work on the
// selected route).
// PA-19.6: problems grouped by the module that has to fix them, each with the
// route it concerns and a button to open that module. "Open module" selects
// the first route named in the group (sheet-level modules work on the
// selected route).
function ProblemGroups({ items }: { items: PaperProblemItem[] }) {
  const { selectedPaper, selectSheet } = usePaperContext();

  const groups = new Map<PaperModuleKey, PaperProblemItem[]>();

  for (const item of items) {
    groups.set(item.module, [...(groups.get(item.module) ?? []), item]);
  }

  const routeName = (sheetId: number | null) =>
    sheetId === null
      ? null
      : (selectedPaper?.order_sheet.find((sheet) => sheet.id === sheetId)
          ?.master_group.name ?? null);

  return (
    <div className="space-y-3">
      {[...groups].map(([module, rows]) => {
        const meta = MODULE_META[module];
        const sheetId = rows.find((row) => row.sheetId !== null)?.sheetId;

        return (
          <div
            key={module}
            className="overflow-hidden rounded-lg border bg-background/60"
          >
            <header className="flex items-center gap-2 bg-muted px-3 py-2 font-medium">
              <CircleAlert
                className="size-4 text-destructive"
                aria-hidden="true"
              />

              {meta.label}

              <Badge
                variant="secondary"
                className="ml-auto bg-destructive/10 text-destructive"
              >
                {rows.length}
              </Badge>
            </header>

            <ul>
              {rows.map((row, index) => {
                const name = routeName(row.sheetId);

                return (
                  <li
                    key={`${index}-${row.message}`}
                    className="flex items-start gap-2.5 border-t px-3 py-2"
                  >
                    {name && (
                      <span className="shrink-0 rounded-md bg-muted px-2 text-xs leading-5 text-muted-foreground">
                        {name}
                      </span>
                    )}

                    {/* The route is shown as the chip, so a leading
                        `Sheet "<route>": ` in the message is dropped. */}
                    <span className="flex-1">
                      {name
                        ? row.message.replace(/^Sheet "[^"]*":\s*/, "")
                        : row.message}
                    </span>
                  </li>
                );
              })}
            </ul>

            {meta.href && (
              <div className="border-t px-3 py-2">
                <Link
                  to={meta.href}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                  onClick={() => {
                    if (sheetId !== undefined && sheetId !== null) {
                      selectSheet(sheetId);
                    }
                  }}
                >
                  Open {meta.label}
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

type ReadinessResultProps = {
  data: PaperReadiness | undefined;
  error: unknown;
  // Epoch ms of the check (react-query's dataUpdatedAt).
  checkedAt: number;
};

// PA-19: the answer to "would the next action pass?". Nothing was changed.
export default function ReadinessResult({
  data,
  error,
  checkedAt,
}: ReadinessResultProps) {
  if (error) {
    return (
      <InlineNotice tone="error">
        <p className="whitespace-pre-line">
          {extractErrorMessage(error, "Failed to check readiness")}
        </p>
      </InlineNotice>
    );
  }

  if (!data) {
    return null;
  }

  const checked = (
    <p className="text-xs text-muted-foreground">
      Checked at {formatTime(checkedAt)}
    </p>
  );

  if (data.action === null) {
    return (
      <InlineNotice title="There is no further action for this paper.">
        {checked}
      </InlineNotice>
    );
  }

  const action = READINESS_ACTION_LABEL[data.action];

  return (
    <div className="space-y-3">
      <InlineNotice
        tone={data.ready ? "success" : "error"}
        title={data.ready ? `Ready to ${action}.` : `Not ready to ${action}.`}
      >
        {data.problemItems?.length ? (
          <ProblemGroups items={data.problemItems} />
        ) : (
          data.problems.length > 0 && (
            <ul className="list-disc space-y-1 pl-5">
              {data.problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )
        )}

        {checked}
      </InlineNotice>

      {data.warnings.length > 0 && (
        <InlineNotice tone="warning" title="Warnings (they do not block)">
          <ul className="list-disc space-y-1 pl-5">
            {data.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </InlineNotice>
      )}
    </div>
  );
}
