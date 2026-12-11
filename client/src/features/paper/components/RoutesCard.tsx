import { useEffect, useState } from "react";
import { Button } from "@/shared/components/ui/button";
import { Badge } from "@/shared/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import { Switch } from "@/shared/components/ui/switch";

import { usePaperContext } from "../context/PaperContext";
import { usePaperProgress } from "../queries/usePaperProgress";
import type { PaperSheet } from "../types/paper.types";
import { formatTime } from "../utils/format";
import { SESSION_LABEL } from "../utils/paperStatus";
import PaperError from "./PaperError";

type RoutesCardProps = {
  sheets: PaperSheet[];
  // PA-17: only while the paper is DRAFT.
  canMarkNoOperation: boolean;
};

// "10:42 am", or a dash when nothing has been saved yet.
function Saved({ at }: { at: string | null | undefined }) {
  return at ? (
    <span className="tabular-nums">{formatTime(new Date(at).getTime())}</span>
  ) : (
    <span className="text-muted-foreground">—</span>
  );
}

// PA-17 + PA-5.9: every route on the paper with what it has saved so far;
// while the paper is a DRAFT a route with no business is marked "no operation".
export default function RoutesCard({
  sheets,
  canMarkNoOperation,
}: RoutesCardProps) {
  const {
    selectedPaperId,
    isLoading,
    isUpdatingSheets,
    setSheetsNoOperation,
    syncSheets,
  } = usePaperContext();

  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    setSyncMessage(null);
  }, [selectedPaperId]);

  const progress = usePaperProgress(selectedPaperId);
  const bySheet = new Map(
    (progress.data?.sheets ?? []).map((row) => [row.sheetId, row]),
  );

  return (
    <section className="space-y-3">
      <div className="space-y-0.5">
        <h2 className="text-lg font-semibold tracking-tight">Routes</h2>

        <p className="text-sm text-muted-foreground">
          {canMarkNoOperation
            ? "Mark a route as no operation when it has no business on this paper."
            : "Last saved times come from each route sheet."}
        </p>
      </div>

      {/* PA-4.11 */}
      {canMarkNoOperation && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            disabled={isLoading || isUpdatingSheets}
            onClick={async () => {
              const added = await syncSheets();

              setSyncMessage(
                added === null
                  ? null
                  : added === 0
                    ? "Every active route already has a sheet."
                    : `Added ${added} ${added === 1 ? "route" : "routes"}.`,
              );
            }}
          >
            Add missing routes
          </Button>

          {syncMessage && (
            <span role="status" className="text-sm text-muted-foreground">
              {syncMessage}
            </span>
          )}
        </div>
      )}

      {/* A failed switch is reported here, not in a banner at the page top. */}
      {canMarkNoOperation && <PaperError scopes={["routes"]} />}

      <div className="overflow-hidden rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="px-4">Route</TableHead>
              <TableHead className="px-4">Session</TableHead>
              <TableHead className="px-4">Orders saved</TableHead>
              <TableHead className="px-4">Trays saved</TableHead>
              <TableHead className="px-4">Collections saved</TableHead>
              <TableHead className="px-4">Progress</TableHead>
              <TableHead className="px-4 text-right">
                {canMarkNoOperation ? "No operation" : "Status"}
              </TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {sheets.map((sheet) => {
              const row = bySheet.get(sheet.id);
              const idle = sheet.no_operation;

              return (
                <TableRow key={sheet.id}>
                  <TableCell className="px-4 font-medium">
                    {sheet.master_group.name}
                  </TableCell>

                  <TableCell className="px-4">
                    <Badge variant="outline">
                      {SESSION_LABEL[sheet.delivery_session]}
                    </Badge>
                  </TableCell>

                  {idle ? (
                    <TableCell
                      colSpan={4}
                      className="px-4 text-muted-foreground"
                    >
                      —
                    </TableCell>
                  ) : (
                    <>
                      <TableCell className="px-4">
                        <Saved at={row?.orderItemsSavedAt} />
                      </TableCell>

                      <TableCell className="px-4">
                        <Saved at={row?.clientTraysSavedAt} />
                      </TableCell>

                      <TableCell className="px-4">
                        <Saved at={row?.collectionsSavedAt} />
                      </TableCell>

                      <TableCell className="px-4 text-sm text-muted-foreground">
                        {canMarkNoOperation
                          ? `${row?.orderLines ?? 0} order lines`
                          : row?.morningEntrySavedAt
                            ? `Morning entry ${formatTime(
                                new Date(row.morningEntrySavedAt).getTime(),
                              )}`
                            : "Morning entry pending"}
                      </TableCell>
                    </>
                  )}

                  <TableCell className="px-4 text-right">
                    {canMarkNoOperation ? (
                      <Switch
                        aria-label={`No operation for ${sheet.master_group.name}`}
                        checked={sheet.no_operation}
                        disabled={isLoading || isUpdatingSheets}
                        onCheckedChange={(checked) => {
                          void setSheetsNoOperation([sheet.id], checked);
                        }}
                      />
                    ) : idle ? (
                      <Badge variant="secondary">No operation</Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Active
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
