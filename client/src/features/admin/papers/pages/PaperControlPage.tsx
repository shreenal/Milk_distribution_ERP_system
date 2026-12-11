import { Fragment, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/shared/components/ui/tabs";
import InlineNotice from "@/features/paper/components/InlineNotice";
import PaperStatusBadge from "@/features/paper/components/PaperStatusBadge";
import ReasonPrompt from "@/features/paper/components/ReasonPrompt";
import { usePaperContext } from "@/features/paper/context/PaperContext";
import { paperApi } from "@/features/paper/api/paper.api";
import {
  useDismissPropagationRow,
  useDismissPropagation,
  useDownloadCsv,
  useRetryPropagationRow,
  useRetryPropagation,
} from "@/features/paper/mutations";
import { AuditPanel } from "../../audit/pages/AuditPage";
import { usePropagationProblems } from "@/features/paper/queries";
import { useVoidedPapers } from "@/features/paper/queries/useVoidedPapers";
import { extractErrorMessage } from "@/features/paper/utils/error";
import { formatSaleDate, formatDayTime } from "@/features/paper/utils/format";

// What the open "dismiss" form acts on: one row (PA-10.11) or every failed
// row of a paper (PA-10.6).
type DismissTarget =
  | { kind: "row"; id: number; paperId: number }
  | { kind: "paper"; paperId: number };

// Propagation problems (PA-10.x), across papers: rows that FAILED, or that
// have been waiting PENDING / PROCESSING for too long. Only FAILED rows can
// be retried or dismissed; stuck rows are shown so they are not invisible.
export default function PaperControlPage() {
  const problemsQuery = usePropagationProblems();
  const { selectedPaperId, refreshPaper } = usePaperContext();

  const [dismissTarget, setDismissTarget] = useState<DismissTarget | null>(
    null,
  );
  const [dismissReason, setDismissReason] = useState("");

  // The Daily Paper page keeps its own copy of the selected paper's
  // propagation; bring it up to date when that paper is acted on here.
  function syncSelectedPaper(paperId: number) {
    if (paperId === selectedPaperId) {
      void refreshPaper();
    }
  }

  const retryPaper = useRetryPropagation({ onSuccess: syncSelectedPaper });
  const retryRow = useRetryPropagationRow({ onSuccess: syncSelectedPaper });

  const closeDismiss = (paperId: number) => {
    setDismissTarget(null);
    setDismissReason("");
    syncSelectedPaper(paperId);
  };
  const dismissPaper = useDismissPropagation({ onSuccess: closeDismiss });
  const dismissRow = useDismissPropagationRow({ onSuccess: closeDismiss });
  const download = useDownloadCsv();

  const problems = problemsQuery.data?.pages.flat() ?? [];

  const isBusy =
    retryPaper.isPending ||
    retryRow.isPending ||
    dismissPaper.isPending ||
    dismissRow.isPending;

  const firstRowOfPaper = new Set<number>();
  const seen = new Set<number>();

  for (const problem of problems) {
    if (!seen.has(problem.paper_id)) {
      seen.add(problem.paper_id);
      firstRowOfPaper.add(problem.id);
    }
  }

  // FAILED rows per paper among the loaded rows (paper-wide actions are only
  // worth offering when there is more than one).
  const failedByPaper = new Map<number, number>();

  for (const problem of problems) {
    if (problem.status === "FAILED") {
      failedByPaper.set(
        problem.paper_id,
        (failedByPaper.get(problem.paper_id) ?? 0) + 1,
      );
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Paper control</h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Background tray updates and the history of every paper action.
        </p>
      </div>

      <Tabs defaultValue="problems">
        <TabsList
          variant="line"
          className="w-full justify-start rounded-none border-b"
        >
          <TabsTrigger value="problems" className="flex-none px-3">
            Propagation problems
          </TabsTrigger>

          <TabsTrigger value="audit" className="flex-none px-3">
            Audit log
          </TabsTrigger>

          <TabsTrigger value="voided" className="flex-none px-3">
            Voided papers
          </TabsTrigger>
        </TabsList>

        <TabsContent value="problems" className="space-y-3 pt-4">
          {problemsQuery.isLoading ? (
            <div role="status" aria-busy="true" className="space-y-3">
              <span className="sr-only">Loading propagation problems...</span>

              <Skeleton className="h-12 rounded-xl" />
              <Skeleton className="h-12 rounded-xl" />
              <Skeleton className="h-12 rounded-xl" />
            </div>
          ) : problemsQuery.isError ? (
            <InlineNotice tone="error">
              <p className="whitespace-pre-line">
                {extractErrorMessage(
                  problemsQuery.error,
                  "Failed to load propagation problems",
                )}
              </p>
            </InlineNotice>
          ) : problems.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center">
              <span className="flex size-10 items-center justify-center rounded-lg bg-muted">
                <ShieldCheck className="size-5" aria-hidden="true" />
              </span>

              <div>
                <p className="font-semibold">No propagation problems</p>

                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  Nothing has failed or stalled across any paper. Rows show up
                  here when a tray update fails or sits unprocessed for more
                  than 10 minutes.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  Failed rows, plus rows pending or processing for over 10
                  minutes. Retry and dismiss act on one row; "all" acts on every
                  failed row of that paper.
                </p>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={download.isPending}
                  onClick={() =>
                    download.mutate({
                      request: () => paperApi.exportPropagationProblemsCsv(),
                      filename: "propagation-problems.csv",
                    })
                  }
                >
                  {download.isPending ? "Exporting..." : "Export CSV"}
                </Button>
              </div>

              <div className="overflow-hidden rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="px-4">Row</TableHead>
                      <TableHead className="px-4">Type</TableHead>
                      <TableHead className="px-4">Paper</TableHead>
                      <TableHead className="px-4">Status</TableHead>
                      <TableHead className="px-4">Attempts</TableHead>
                      <TableHead className="px-4">Last error</TableHead>
                      <TableHead className="px-4">Updated</TableHead>
                      <TableHead className="px-4 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {problems.map((row) => {
                      const first = firstRowOfPaper.has(row.id);
                      const rowDismissing =
                        dismissTarget?.kind === "row" &&
                        dismissTarget.id === row.id;
                      const paperDismissing =
                        first &&
                        dismissTarget?.kind === "paper" &&
                        dismissTarget.paperId === row.paper_id;
                      const showPaperWide =
                        first && (failedByPaper.get(row.paper_id) ?? 0) > 1;

                      return (
                        <Fragment key={row.id}>
                          <TableRow className="align-top">
                            <TableCell className="px-4 font-mono text-xs">
                              #{row.id}
                            </TableCell>

                            <TableCell className="px-4 font-mono text-xs">
                              {row.type}
                            </TableCell>

                            <TableCell className="px-4">
                              <span className="tabular-nums">
                                #{row.paper_id}
                              </span>

                              {row.paper && (
                                <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                                  {formatSaleDate(row.paper.sale_date)}
                                  <PaperStatusBadge
                                    status={row.paper.status}
                                    className="h-5 px-2 text-xs"
                                  />
                                </div>
                              )}
                            </TableCell>

                            <TableCell className="px-4">
                              {row.status === "FAILED" ? (
                                <Badge
                                  variant="destructive"
                                  className="h-5 px-2 text-xs"
                                >
                                  Failed
                                </Badge>
                              ) : (
                                <Badge
                                  variant="secondary"
                                  className="h-5 bg-amber-500/10 px-2 text-xs text-amber-700 dark:text-amber-300"
                                >
                                  Stuck {row.status.toLowerCase()}
                                </Badge>
                              )}
                            </TableCell>

                            <TableCell className="px-4 tabular-nums">
                              {row.attempts}
                            </TableCell>

                            <TableCell
                              className={
                                row.last_error
                                  ? "max-w-sm px-4 whitespace-normal wrap-break-word"
                                  : "px-4 text-muted-foreground"
                              }
                            >
                              {row.last_error ?? "Not picked up by the queue"}
                            </TableCell>

                            <TableCell className="px-4 text-muted-foreground tabular-nums">
                              {formatDayTime(row.updated_at)}
                            </TableCell>

                            <TableCell className="px-4 text-right">
                              {!rowDismissing && !paperDismissing && (
                                <div className="flex flex-wrap items-center justify-end gap-1">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-destructive"
                                    disabled={isBusy}
                                    onClick={() =>
                                      setDismissTarget({
                                        kind: "row",
                                        id: row.id,
                                        paperId: row.paper_id,
                                      })
                                    }
                                  >
                                    Dismiss
                                  </Button>

                                  <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={isBusy}
                                    onClick={() =>
                                      retryRow.mutate({
                                        outboxId: row.id,
                                        paperId: row.paper_id,
                                      })
                                    }
                                  >
                                    Retry
                                  </Button>

                                  {showPaperWide && (
                                    <>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="text-destructive"
                                        disabled={isBusy}
                                        onClick={() =>
                                          setDismissTarget({
                                            kind: "paper",
                                            paperId: row.paper_id,
                                          })
                                        }
                                      >
                                        Dismiss all
                                      </Button>

                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={isBusy}
                                        onClick={() =>
                                          retryPaper.mutate(row.paper_id)
                                        }
                                      >
                                        Retry all
                                      </Button>
                                    </>
                                  )}
                                </div>
                              )}
                            </TableCell>
                          </TableRow>

                          {(rowDismissing || paperDismissing) && (
                            <TableRow className="bg-muted/25 hover:bg-muted/25">
                              <TableCell colSpan={8} className="p-4">
                                <ReasonPrompt
                                  autoFocus
                                  label={
                                    rowDismissing
                                      ? `Reason for dismissing row #${row.id} of paper #${row.paper_id} (required)`
                                      : `Reason for dismissing the failed updates of paper #${row.paper_id} (required)`
                                  }
                                  confirmLabel="Confirm dismiss"
                                  disabled={isBusy}
                                  value={dismissReason}
                                  onChange={setDismissReason}
                                  onCancel={() => {
                                    setDismissTarget(null);
                                    setDismissReason("");
                                  }}
                                  onConfirm={(reason) =>
                                    (rowDismissing
                                      ? dismissRow.mutateAsync({
                                          outboxId: row.id,
                                          paperId: row.paper_id,
                                          reason,
                                        })
                                      : dismissPaper.mutateAsync({
                                          paperId: row.paper_id,
                                          reason,
                                        })
                                    ).catch(() => undefined)
                                  }
                                />
                              </TableCell>
                            </TableRow>
                          )}
                        </Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  Showing {problems.length} rows, oldest first.
                </p>

                {problemsQuery.hasNextPage && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={problemsQuery.isFetchingNextPage}
                    onClick={() => {
                      void problemsQuery.fetchNextPage();
                    }}
                  >
                    Load more
                  </Button>
                )}
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="audit" className="pt-4">
          <AuditPanel />
        </TabsContent>

        <TabsContent value="voided" className="pt-4">
          <VoidedPapersPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
  // PA-21: the record of papers an admin voided.
  function VoidedPapersPanel() {
    const query = useVoidedPapers();
    const rows = query.data ?? [];

    if (query.isLoading) {
      return (
        <div role="status" aria-busy="true" className="space-y-3">
          <span className="sr-only">Loading voided papers...</span>

          <Skeleton className="h-12 rounded-xl" />
          <Skeleton className="h-12 rounded-xl" />
        </div>
      );
    }

    if (query.isError) {
      return (
        <InlineNotice tone="error">
          <p className="whitespace-pre-line">
            {extractErrorMessage(query.error, "Failed to load voided papers")}
          </p>
        </InlineNotice>
      );
    }

    if (rows.length === 0) {
      return (
        <p className="text-sm text-muted-foreground">
          No paper has been voided.
        </p>
      );
    }

    return (
      <div className="overflow-hidden rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="px-4">Sale date</TableHead>
              <TableHead className="px-4">Status</TableHead>
              <TableHead className="px-4">Reason</TableHead>
              <TableHead className="px-4">By</TableHead>
              <TableHead className="px-4">Voided</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} className="align-top">
                <TableCell className="px-4">
                  {formatSaleDate(row.sale_date)}
                  <div className="text-xs text-muted-foreground">
                    Paper #{row.paper_id}
                  </div>
                </TableCell>

                <TableCell className="px-4">
                  <PaperStatusBadge
                    status={row.status}
                    className="h-5 px-2 text-xs"
                  />
                </TableCell>

                <TableCell className="max-w-sm px-4 whitespace-normal wrap-break-word">
                  {row.reason}
                </TableCell>

                <TableCell className="px-4 text-muted-foreground">
                  {row.user_id === null
                    ? "Unknown user"
                    : `User #${row.user_id}`}
                </TableCell>

                <TableCell className="px-4 tabular-nums">
                  {formatDayTime(row.created_at)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }
}
