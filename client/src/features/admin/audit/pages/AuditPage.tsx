import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";

import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Label } from "@/shared/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import { Skeleton } from "@/shared/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import { cn } from "@/lib/utils";
import { MasterDatePicker } from "@/features/masters/shared/components/MasterDatePicker";
import { paperApi } from "@/features/paper/api/paper.api";
import InlineNotice from "@/features/paper/components/InlineNotice";
import PaperStatusBadge from "@/features/paper/components/PaperStatusBadge";
import { useDownloadCsv } from "@/features/paper/mutations";
import { usePaperByDate } from "@/features/paper/queries";
import { usePaperAuditPages } from "@/features/paper/queries/usePaperAuditPages";
import type {
  PaperAuditAction,
  PaperAuditEntry,
  PaperAuditUser,
} from "@/features/paper/types/paper.types";
import { extractErrorMessage } from "@/features/paper/utils/error";
import { formatDayTime, formatSaleDate } from "@/features/paper/utils/format";

function actionLabel(action: string) {
  return action
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

const ALL = "ALL";

const ACTIONS: PaperAuditAction[] = [
  "GENERATED",
  "GENERATED_BACKFILL",
  "NIGHT_SUBMITTED",
  "MORNING_SUBMITTED",
  "MORNING_REVERTED",
  "FINALIZED",
  "REOPENED",
  "SHEET_OPERATION_CHANGED",
  "PROPAGATION_RETRIED",
  "PROPAGATION_DISMISSED",
  "ORDER_REPRICED",
  "PURCHASE_RATES_RECALCULATED",
  "PURCHASE_TRAYS_REEVALUATED",
];

const ACTION_ITEMS = [
  { value: ALL, label: "All actions" },
  ...ACTIONS.map((action) => ({ value: action, label: actionLabel(action) })),
];

// Same tints as the paper status badges, so an action reads like the status it leads to.
const ACTION_TONE: Record<PaperAuditAction, string> = {
  GENERATED: "bg-muted text-muted-foreground",
  GENERATED_BACKFILL: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  NIGHT_SUBMITTED: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  MORNING_SUBMITTED: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  MORNING_REVERTED: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  FINALIZED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  REOPENED: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  SHEET_OPERATION_CHANGED: "bg-muted text-muted-foreground",
  PROPAGATION_RETRIED: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  PROPAGATION_DISMISSED: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  ORDER_REPRICED: "bg-muted text-muted-foreground",
  PURCHASE_RATES_RECALCULATED: "bg-muted text-muted-foreground",
  PURCHASE_TRAYS_REEVALUATED: "bg-muted text-muted-foreground",
};

// function userLabel(entry: PaperAuditEntry) {
//   if (!entry.user) {
//     // The user row was deleted (the log keeps the entry).
//     return "Unknown user";
//   }

//   const name = `${entry.user.first_name} ${entry.user.last_name}`.trim();

//   return name
//     ? `${name} (${entry.user.username})`
//     : entry.user.username;
// }

function StatusChange({ entry }: { entry: PaperAuditEntry }) {
  if (!entry.to_status) {
    return null;
  }

  if (!entry.from_status || entry.from_status === entry.to_status) {
    return <PaperStatusBadge status={entry.to_status} />;
  }

  return (
    <span className="flex items-center gap-1.5">
      <PaperStatusBadge status={entry.from_status} />
      <ArrowRight
        className="size-3.5 text-muted-foreground"
        aria-label="changed to"
      />
      <PaperStatusBadge status={entry.to_status} />
    </span>
  );
}

function fullName(user: PaperAuditUser) {
  const name = `${user.first_name} ${user.last_name}`.trim();

  return name || user.username;
}

// PA-20 (ADMIN only): who did what to a paper, and when. Used as the
// "Audit log" tab of Paper control and by the standalone Audit Log page.
export function AuditPanel() {
  const [date, setDate] = useState("");
  // PA-20.6: the day the action was taken (IST), not the paper's sale date.
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [actionFilter, setActionFilter] = useState(ALL);
  const [userFilter, setUserFilter] = useState(ALL);
  // The API has no list of users, so the choices are the people seen in this
  // paper's log so far (they stay while a user filter narrows the entries).
  const [seenUsers, setSeenUsers] = useState<{
    target: number | "all" | null;
    users: PaperAuditUser[];
  }>({ target: null, users: [] });

  const dateLookup = usePaperByDate(date === "" ? null : date);
  const found = dateLookup.data ?? null;
  const paperId = found?.paper.id ?? null;

  // No sale date picked = the log of every paper (PA-20.8).
  const target: number | "all" | null = date === "" ? "all" : paperId;

  const filters = {
    action:
      actionFilter === ALL ? undefined : (actionFilter as PaperAuditAction),
    userId: userFilter === ALL ? undefined : Number(userFilter),
    dateFrom: dateFrom === "" ? undefined : dateFrom,
    dateTo: dateTo === "" ? undefined : dateTo,
  };

  const auditQuery = usePaperAuditPages(target, filters);
  const download = useDownloadCsv();

  const entries = auditQuery.data?.pages.flat() ?? [];

  useEffect(() => {
    setSeenUsers((previous) => {
      const base = previous.target === target ? previous.users : [];
      const added = entries
        .map((entry) => entry.user)
        .filter(
          (user): user is PaperAuditUser =>
            user !== null && !base.some((known) => known.id === user.id),
        );

      return added.length === 0 && previous.target === target
        ? previous
        : {
            paperId,
            target,
            users: [
              ...base,
              ...added.filter(
                (user, index) =>
                  added.findIndex((other) => other.id === user.id) === index,
              ),
            ],
          };
    });
    // `entries` is derived from `auditQuery.data`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auditQuery.data, target]);

  const userItems = [
    { value: ALL, label: "All users" },
    ...seenUsers.users.map((user) => ({
      value: String(user.id),
      label: fullName(user),
    })),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-52 space-y-1.5">
          <Label htmlFor="audit-date">Sale date (optional)</Label>

          <MasterDatePicker
            id="audit-date"
            ariaLabel="Pick the sale date of the paper"
            placeholder="All papers"
            value={date}
            onChange={(value) => {
              setDate(value);
              setActionFilter(ALL);
              setUserFilter(ALL);
            }}
          />
        </div>

        <div className="w-44 space-y-1.5">
          <Label htmlFor="audit-from">Actions from</Label>

          <MasterDatePicker
            id="audit-from"
            ariaLabel="Pick the first day of the actions"
            placeholder="Any"
            value={dateFrom}
            onChange={(value) => {
              setDateFrom(value);

              if (dateTo !== "" && value > dateTo) {
                setDateTo("");
              }
            }}
          />
        </div>

        <div className="w-44 space-y-1.5">
          <Label htmlFor="audit-to">Actions to</Label>

          <MasterDatePicker
            id="audit-to"
            ariaLabel="Pick the last day of the actions"
            placeholder="Any"
            value={dateTo}
            disabledBefore={dateFrom || undefined}
            onChange={setDateTo}
          />
        </div>

        {(date !== "" || dateFrom !== "" || dateTo !== "") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDate("");
              setDateFrom("");
              setDateTo("");
              setActionFilter(ALL);
              setUserFilter(ALL);
            }}
          >
            Clear
          </Button>
        )}
      </div>

      {date === "" && (
        <p className="text-sm text-muted-foreground">
          Showing every paper. Pick a sale date to narrow it to one paper.
        </p>
      )}

      {date !== "" && dateLookup.isError && (
        <InlineNotice tone="error">
          <p className="whitespace-pre-line">
            {extractErrorMessage(
              dateLookup.error,
              "Failed to look up the paper",
            )}
          </p>
        </InlineNotice>
      )}

      {date !== "" &&
        !dateLookup.isLoading &&
        !dateLookup.isError &&
        found === null && (
          <p className="text-sm text-muted-foreground">
            No paper exists for {formatSaleDate(date)}.
          </p>
        )}

      {(found || date === "") && (
        <>
          {found ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3">
              <b className="font-semibold">
                {formatSaleDate(found.paper.sale_date)}
              </b>

              <PaperStatusBadge
                status={found.paper.status}
                className="h-5 px-2 text-xs"
              />

              <span className="text-xs text-muted-foreground">
                Paper #{found.paper.id}
                {auditQuery.data &&
                  ` · ${entries.length}${auditQuery.hasNextPage ? "+" : ""} ${
                    entries.length === 1 ? "entry" : "entries"
                  }, newest first`}
              </span>
            </div>
          ) : (
            <div className="rounded-xl border px-4 py-3 text-sm text-muted-foreground">
              All papers
              {auditQuery.data &&
                ` · ${entries.length}${auditQuery.hasNextPage ? "+" : ""} ${
                  entries.length === 1 ? "entry" : "entries"
                }, newest first`}
            </div>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="audit-action">Action</Label>

              <Select
                items={ACTION_ITEMS}
                value={actionFilter}
                onValueChange={(value) => setActionFilter(value ?? ALL)}
              >
                <SelectTrigger id="audit-action" className="w-60">
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  {ACTION_ITEMS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-user">User</Label>

              <Select
                items={userItems}
                value={userFilter}
                onValueChange={(value) => setUserFilter(value ?? ALL)}
              >
                <SelectTrigger id="audit-user" className="w-48">
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  {userItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              variant="outline"
              className="ml-auto"
              disabled={download.isPending || target === null}
              onClick={() => {
                if (target === null) return;

                download.mutate({
                  request: () => paperApi.exportAuditCsv(target, filters),
                  filename: "paper-audit.csv",
                });
              }}
            >
              {download.isPending ? "Exporting..." : "Export CSV"}
            </Button>
          </div>

          {auditQuery.isLoading ? (
            <div role="status" aria-busy="true" className="space-y-3">
              <span className="sr-only">Loading audit log...</span>

              <Skeleton className="h-12 rounded-xl" />
              <Skeleton className="h-12 rounded-xl" />
              <Skeleton className="h-12 rounded-xl" />
            </div>
          ) : auditQuery.isError ? (
            <InlineNotice tone="error">
              <p className="whitespace-pre-line">
                {extractErrorMessage(
                  auditQuery.error,
                  "Failed to load the audit log",
                )}
              </p>
            </InlineNotice>
          ) : entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No audit entries match.
            </p>
          ) : (
            <>
              <div className="overflow-hidden rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="px-4">When</TableHead>
                      {date === "" && (
                        <TableHead className="px-4">Paper</TableHead>
                      )}
                      <TableHead className="px-4">Action</TableHead>
                      <TableHead className="px-4">Status change</TableHead>
                      <TableHead className="px-4">By</TableHead>
                      <TableHead className="px-4">Reason / details</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {entries.map((entry) => (
                      <TableRow key={entry.id} className="align-top">
                        <TableCell className="px-4 tabular-nums">
                          <time dateTime={entry.created_at}>
                            {formatDayTime(entry.created_at)}
                          </time>
                        </TableCell>

                        {date === "" && (
                          <TableCell className="px-4">
                            {entry.order_paper
                              ? formatSaleDate(entry.order_paper.sale_date)
                              : `#${entry.order_paper_id}`}
                          </TableCell>
                        )}

                        <TableCell className="px-4">
                          <Badge
                            variant="secondary"
                            className={cn(
                              "h-5 px-2 text-xs",
                              ACTION_TONE[entry.action],
                            )}
                          >
                            {entry.action}
                          </Badge>
                        </TableCell>

                        <TableCell className="px-4">
                          <StatusChange entry={entry} />
                        </TableCell>

                        <TableCell className="px-4">
                          {entry.user ? (
                            <>
                              <div className="font-medium">
                                {fullName(entry.user)}
                              </div>

                              <div className="text-xs text-muted-foreground">
                                {entry.user.username}
                              </div>
                            </>
                          ) : (
                            <span className="text-muted-foreground">
                              Unknown user
                            </span>
                          )}
                        </TableCell>

                        <TableCell className="max-w-sm px-4 whitespace-normal wrap-break-word">
                          {entry.reason && <p>{entry.reason}</p>}

                          {entry.details !== null &&
                            entry.details !== undefined && (
                              <details>
                                <summary className="cursor-pointer text-xs text-muted-foreground">
                                  Details
                                </summary>

                                <pre className="mt-2 overflow-x-auto rounded-md bg-muted/40 p-3 text-xs">
                                  {JSON.stringify(entry.details, null, 2)}
                                </pre>
                              </details>
                            )}

                          {!entry.reason &&
                            (entry.details === null ||
                              entry.details === undefined) && (
                              <span className="text-muted-foreground">—</span>
                            )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {auditQuery.hasNextPage && (
                <Button
                  variant="outline"
                  disabled={auditQuery.isFetchingNextPage}
                  onClick={() => {
                    void auditQuery.fetchNextPage();
                  }}
                >
                  Load older
                </Button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

// The standalone "Audit Log" page (/admin/audit).
export default function AuditPage() {
  return (
    <div className="mx-auto w-full max-w-none space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Audit log</h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Every action taken on a paper, newest first.
        </p>
      </div>

      <AuditPanel />
    </div>
  );
}
