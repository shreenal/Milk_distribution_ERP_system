import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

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
import { MasterDatePicker } from "@/features/masters/shared/components/MasterDatePicker";
import { formatDateString } from "@/features/masters/shared/helpers/date.helper";

import InlineNotice from "../components/InlineNotice";
import PaperStatusBadge from "../components/PaperStatusBadge";
import StuckPapersCard from "../components/StuckPapersCard";
import { usePaperContext } from "../context/PaperContext";
import { usePaperList } from "../queries/usePaperList";
import type {
  OrderPaperStatus,
  PaperListItem,
  PaperListQuery,
} from "../types/paper.types";
import { extractErrorMessage } from "../utils/error";
import { formatDayTime, formatSaleDate, formatWeekday } from "../utils/format";
import { PAPER_STATUS_META } from "../utils/paperStatus";

const ALL = "ALL";
const PAGE_SIZE = 50;

const STATUS_ITEMS = [
  { value: ALL, label: "All statuses" },
  ...(Object.keys(PAPER_STATUS_META) as OrderPaperStatus[]).map((status) => ({
    value: status,
    label: PAPER_STATUS_META[status].label,
  })),
];

type RangeKey = "30" | "MONTH" | "ALL" | "CUSTOM";

const RANGE_ITEMS: { value: RangeKey; label: string }[] = [
  { value: "30", label: "Last 30 days" },
  { value: "MONTH", label: "This month" },
  { value: "ALL", label: "All time" },
  { value: "CUSTOM", label: "Custom range…" },
];

const SORT_ITEMS = [
  { value: "desc", label: "Newest sale date" },
  { value: "asc", label: "Oldest sale date" },
];

// The date range a preset stands for, as YYYY-MM-DD (inclusive).
function presetRange(range: RangeKey): { from?: string; to?: string } {
  const now = new Date();

  if (range === "30") {
    return {
      from: formatDateString(
        new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30),
      ),
    };
  }

  if (range === "MONTH") {
    return {
      from: formatDateString(new Date(now.getFullYear(), now.getMonth(), 1)),
      to: formatDateString(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
    };
  }

  return {};
}

function PropagationCell({ item }: { item: PaperListItem }) {
  const propagation = item.summary?.propagation;

  if (propagation?.status === "FAILED") {
    return (
      <Badge variant="destructive" className="h-5 px-2 text-xs">
        Failed {propagation.failed}
      </Badge>
    );
  }

  if (propagation?.status === "IN_PROGRESS") {
    return (
      <Badge variant="secondary" className="h-5 px-2 text-xs">
        In progress
      </Badge>
    );
  }

  if (propagation && propagation.dismissed > 0) {
    return (
      <Badge variant="outline" className="h-5 px-2 text-xs">
        Dismissed {propagation.dismissed}
      </Badge>
    );
  }

  // Nothing has been propagated until the paper has been finalized once.
  return (
    <span className="text-xs text-muted-foreground">
      {item.paper.finalized_at || item.paper.reopened_at ? "Complete" : "—"}
    </span>
  );
}

function Stamp({ at }: { at: string | null }) {
  return at ? (
    <span className="tabular-nums">{formatDayTime(at)}</span>
  ) : (
    <span className="text-muted-foreground">—</span>
  );
}

// PA-5.7 / PA-5.8: every paper with its status and when each step happened.
// A row opens that paper on the Daily Papers page.
export default function PaperHistoryPage() {
  const navigate = useNavigate();
  const { selectDate, current } = usePaperContext();

  const [status, setStatus] = useState(ALL);
  const [range, setRange] = useState<RangeKey>("30");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const dates =
    range === "CUSTOM"
      ? { from: customFrom || undefined, to: customTo || undefined }
      : presetRange(range);

  const query: PaperListQuery = {
    page,
    pageSize: PAGE_SIZE,
    order,
    status: status === ALL ? undefined : (status as OrderPaperStatus),
    dateFrom: dates.from,
    dateTo: dates.to,
  };

  const listQuery = usePaperList(query);
  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const first = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const last = (page - 1) * PAGE_SIZE + items.length;

  // A filter change always goes back to the first page.
  function change(apply: () => void) {
    apply();
    setPage(1);
  }

  function open(saleDate: string) {
    void selectDate(saleDate.slice(0, 10));
    navigate("/paper");
  }

  return (
    <div className="mx-auto w-full max-w-none p-4 sm:p-6 space-y-5 ">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Paper history</h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Every daily paper, by sale date.
        </p>
      </div>

      <StuckPapersCard onOpen={open} />

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="history-jump">Jump to date</Label>

          <MasterDatePicker
            id="history-jump"
            ariaLabel="Pick a date to open"
            placeholder="DD/MM/YYYY"
            value=""
            onChange={(value) => {
              if (value) open(value);
            }}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="history-status">Status</Label>

          <Select
            items={STATUS_ITEMS}
            value={status}
            onValueChange={(value) => change(() => setStatus(value ?? ALL))}
          >
            <SelectTrigger id="history-status" className="w-44">
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              {STATUS_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="history-range">Range</Label>

          <Select
            items={RANGE_ITEMS}
            value={range}
            onValueChange={(value) =>
              change(() => setRange((value as RangeKey | null) ?? "30"))
            }
          >
            <SelectTrigger id="history-range" className="w-44">
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              {RANGE_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {range === "CUSTOM" && (
          <>
            <div className="w-44 space-y-1.5">
              <Label htmlFor="history-from">From</Label>

              <MasterDatePicker
                id="history-from"
                ariaLabel="Pick the first sale date"
                placeholder="Any"
                value={customFrom}
                onChange={(value) =>
                  change(() => {
                    setCustomFrom(value);

                    if (customTo !== "" && value > customTo) {
                      setCustomTo("");
                    }
                  })
                }
              />
            </div>

            <div className="w-44 space-y-1.5">
              <Label htmlFor="history-to">To</Label>

              <MasterDatePicker
                id="history-to"
                ariaLabel="Pick the last sale date"
                placeholder="Any"
                value={customTo}
                disabledBefore={customFrom || undefined}
                onChange={(value) => change(() => setCustomTo(value))}
              />
            </div>
          </>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="history-sort">Sort</Label>

          <Select
            items={SORT_ITEMS}
            value={order}
            onValueChange={(value) =>
              change(() => setOrder(value === "asc" ? "asc" : "desc"))
            }
          >
            <SelectTrigger id="history-sort" className="w-44">
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              {SORT_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {listQuery.isLoading ? (
        <div role="status" aria-busy="true" className="space-y-3">
          <span className="sr-only">Loading papers...</span>

          <Skeleton className="h-12 rounded-xl" />
          <Skeleton className="h-12 rounded-xl" />
          <Skeleton className="h-12 rounded-xl" />
        </div>
      ) : listQuery.isError ? (
        <InlineNotice tone="error">
          <p className="whitespace-pre-line">
            {extractErrorMessage(listQuery.error, "Failed to load papers")}
          </p>
        </InlineNotice>
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          No paper matches these filters.
        </p>
      ) : (
        <>
          <div className="overflow-hidden rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-4">Sale date</TableHead>
                  <TableHead className="px-4">Status</TableHead>
                  <TableHead className="px-4">Night submitted</TableHead>
                  <TableHead className="px-4">Morning submitted</TableHead>
                  <TableHead className="px-4">Finalized</TableHead>
                  <TableHead className="px-4">Reopened</TableHead>
                  <TableHead className="px-4">Last updated</TableHead>
                  <TableHead className="px-4">Tray propagation</TableHead>
                  <TableHead className="w-8 px-4" />
                </TableRow>
              </TableHeader>

              <TableBody>
                {items.map((item) => {
                  const { paper } = item;
                  const key = paper.sale_date.slice(0, 10);

                  return (
                    <TableRow
                      key={paper.id}
                      tabIndex={0}
                      className="cursor-pointer"
                      onClick={() => open(paper.sale_date)}
                      onKeyDown={(event) => {
                        // A link opens on Enter and on Space.
                        if (event.key !== "Enter" && event.key !== " ") return;

                        event.preventDefault();
                        open(paper.sale_date);
                      }}
                    >
                      <TableCell className="px-4">
                        <span className="font-medium">
                          {formatSaleDate(paper.sale_date)}
                        </span>{" "}
                        <span className="text-xs text-muted-foreground">
                          {formatWeekday(paper.sale_date)}
                        </span>
                        {key === current?.dates.delivery && (
                          <Badge variant="outline" className="ml-2">
                            Today
                          </Badge>
                        )}
                        {key === current?.dates.ordering && (
                          <Badge variant="outline" className="ml-2">
                            Tomorrow
                          </Badge>
                        )}
                      </TableCell>

                      <TableCell className="px-4">
                        <PaperStatusBadge
                          status={paper.status}
                          className="h-5 px-2 text-xs"
                        />
                      </TableCell>

                      <TableCell className="px-4">
                        <Stamp at={paper.night_entry_submitted_at} />
                      </TableCell>

                      <TableCell className="px-4">
                        <Stamp at={paper.morning_entry_submitted_at} />
                      </TableCell>

                      <TableCell className="px-4">
                        <Stamp at={paper.finalized_at} />
                      </TableCell>

                      <TableCell className="px-4">
                        <Stamp at={paper.reopened_at} />
                      </TableCell>

                      <TableCell className="px-4">
                        <Stamp at={paper.updated_at} />
                      </TableCell>

                      <TableCell className="px-4">
                        <PropagationCell item={item} />
                      </TableCell>

                      <TableCell className="px-4">
                        <ArrowRight
                          className="size-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-muted-foreground">
              Showing {first}–{last} of {total} papers
            </span>

            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || listQuery.isFetching}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages || listQuery.isFetching}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
