import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { CellValueChangedEvent } from "ag-grid-community";

import { useAuthStore } from "@/features/auth/store/authStore";
import { usePaperContext } from "@/features/paper/context";
import { extractErrorMessage } from "@/features/paper/utils/error";
import { getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

import {
  DairyTraysAdminPanel,
  DairyTraysGrid,
  DairyTraysToolbar,
} from "../components";

import { useDairyTrays } from "../queries/useDairyTrays";
import { useSaveDairyTrays } from "../mutations/useSaveDairyTrays";
import { keepsEditsOn409 } from "../api/dairy-trays.api";

import type {
  DairyTrayRow,
  DeliverySession,
  SaveDairyTrayEntry,
} from "../types/dairy-trays.types";

type Draft = {
  token: string | null;
  rows: DairyTrayRow[];
  entries: Record<string, SaveDairyTrayEntry>;
};

const SESSIONS: DeliverySession[] = ["NIGHT", "MORNING"];
const MAX_SAVE_ENTRIES = 5000;

function rowKey(row: Pick<DairyTrayRow, "vehicleId" | "deliverySession">) {
  return `${row.vehicleId}_${row.deliverySession}`;
}

function entryKey(entry: SaveDairyTrayEntry) {
  return `${entry.vehicleId}_${entry.deliverySession}_${entry.trayTypeId}`;
}

export default function DairyTraysPage() {
  const { selectedPaperId } = usePaperContext();

  // Unsaved grid edits are scoped to one paper.
  return <DairyTraysContent key={selectedPaperId} />;
}

function DairyTraysContent() {
  const { selectedPaperId } = usePaperContext();
  const queryClient = useQueryClient();
  const isAdmin = useAuthStore((state) => state.user?.role === "ADMIN");

  const { data, isLoading, error } = useDairyTrays(selectedPaperId ?? 0);
  const saveDairyTrays = useSaveDairyTrays();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [reconcileInactive, setReconcileInactive] = useState(false);
  // True from a successful save until the refetch has replaced the rows, so
  // the old returned values are not shown and no second save uses an old token.
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadedRows = useMemo(
    () => structuredClone(data?.rows ?? []),
    [data?.rows],
  );

  if (selectedPaperId === null) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <p className="text-sm text-muted-foreground">No paper selected.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading dairy trays...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <p className="whitespace-pre-line text-sm text-destructive">
          {extractErrorMessage(error, "Failed to load dairy trays.")}
        </p>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const trayData = data;
  const paperId = selectedPaperId;
  const currentRows = draft?.rows ?? loadedRows;
  const isSaving = saveDairyTrays.isPending || isRefreshing;

  function handleCellValueChanged(event: CellValueChangedEvent<DairyTrayRow>) {
    const field = event.colDef.field;
    const row = event.data;
    const match = field?.match(/^tray_(\d+)_returned$/);

    if (!field || !row || !match) {
      return;
    }

    const entry: SaveDairyTrayEntry = {
      vehicleId: row.vehicleId,
      trayTypeId: Number(match[1]),
      returned: Number(event.newValue ?? 0),
      deliverySession: row.deliverySession,
    };

    setDraft((current) => {
      const source = current ?? {
        token: trayData.dairyTraysUpdatedAt,
        rows: structuredClone(loadedRows),
        entries: {},
      };

      return {
        ...source,
        rows: source.rows.map((sourceRow) =>
          rowKey(sourceRow) === rowKey(row)
            ? { ...sourceRow, [field]: entry.returned }
            : sourceRow,
        ),
        entries: {
          ...source.entries,
          [entryKey(entry)]: entry,
        },
      };
    });
  }

  function handleReconcileInactiveChange(value: boolean) {
    setDraft(null);
    setReconcileInactive(value);

    void queryClient.invalidateQueries({
      queryKey: ["dairy-trays", "paper", paperId],
    });
  }

  function handleSave() {
    if (!trayData.workflow.editable || trayData.dairyTraysUpdatedAt === null) {
      return;
    }

    const entries = draft ? Object.values(draft.entries) : [];

    if (entries.length === 0) {
      toast.add({
        title: "No changes to save",
        description: "Edit a Returned cell before saving.",
        type: "info",
      });
      return;
    }

    if (entries.length > MAX_SAVE_ENTRIES) {
      toast.add({
        title: "Too many dairy tray changes",
        description: `Save at most ${MAX_SAVE_ENTRIES} returned cells at a time.`,
        type: "error",
      });
      return;
    }

    saveDairyTrays.mutate(
      {
        paperId,
        payload: {
          entries,
          expectedUpdatedAt: draft?.token ?? trayData.dairyTraysUpdatedAt,
        },
        reconcileInactive,
      },
      {
        onSuccess: () => {
          // DT-14.5: keep showing the saved values until the new data is in.
          setIsRefreshing(true);

          void queryClient
            .invalidateQueries({ queryKey: ["dairy-trays", "paper", paperId] })
            .finally(() => {
              setDraft(null);
              setIsRefreshing(false);
            });
        },
        onError: (saveError) => {
          // DT-14.5: only a 409 that means "the data changed" discards the
          // edits. A timeout or a return discrepancy keeps them.
          if (
            getApiErrorStatus(saveError) === 409 &&
            !keepsEditsOn409(saveError)
          ) {
            setDraft(null);
          }
        },
      },
    );
  }

  // DT-3.3 / DT-5.3: with no header a save is always refused, so editing is
  // not offered. A purchase save, a paper generation or the admin
  // recalculation creates the header.
  const hasHeader = trayData.dairyTraysUpdatedAt !== null;
  const editable = trayData.workflow.editable && hasHeader && !isRefreshing;

  return (
    <div className="flex flex-col gap-6">
      <DairyTraysToolbar
        isSaving={isSaving}
        disabled={!editable}
        reconcileInactive={reconcileInactive}
        onSave={handleSave}
      />

      {!trayData.workflow.editable && (
        <p className="text-sm text-muted-foreground">
          Returns can be edited only while the paper is NIGHT_SUBMITTED or
          REOPENED (current status: {trayData.workflow.status}).
        </p>
      )}

      {trayData.workflow.editable && !hasHeader && (
        <p className="text-sm text-muted-foreground">
          Dairy tray tracking has not been generated for this paper, so returns
          cannot be saved yet. It is created when a purchase is saved, or by an
          administrator running the dairy tray recalculation.
        </p>
      )}

      {isAdmin && (
        <DairyTraysAdminPanel
          reconcileInactive={reconcileInactive}
          canReconcile={editable}
          onReconcileInactiveChange={handleReconcileInactiveChange}
        />
      )}

      {SESSIONS.map((session) => {
        const rows = currentRows.filter(
          (row) => row.deliverySession === session,
        );

        return (
          <section className="w-full space-y-2" key={session}>
            <h3 className="text-sm font-semibold">{session} session</h3>

            {rows.length === 0 ? (
              <p className="rounded-md border p-4 text-sm text-muted-foreground">
                No dairy tray activity for this session.
              </p>
            ) : (
              <DairyTraysGrid
                columns={trayData.columns}
                rows={rows}
                totals={trayData.sessionTotals[session]}
                session={session}
                editable={editable}
                reconcileInactive={reconcileInactive}
                onCellValueChanged={handleCellValueChanged}
              />
            )}
          </section>
        );
      })}
    </div>
  );
}
