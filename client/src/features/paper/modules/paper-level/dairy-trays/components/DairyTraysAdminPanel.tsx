import { useState } from "react";

import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";

import { useRecalculateDairyTrays } from "../mutations/useRecalculateDairyTrays";

type DairyTraysAdminPanelProps = {
  reconcileInactive: boolean;
  canReconcile: boolean;
  onReconcileInactiveChange: (value: boolean) => void;
};

export function DairyTraysAdminPanel({
  reconcileInactive,
  canReconcile,
  onReconcileInactiveChange,
}: DairyTraysAdminPanelProps) {
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const recalculate = useRecalculateDairyTrays();

  return (
    <section className="flex flex-col gap-4 rounded-md border p-4">
      <h3 className="text-sm font-semibold">Admin tools</h3>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          Inactive vehicles and tray types are read-only in the normal view.
          Reconcile them here.
        </p>

        <Button
          type="button"
          variant={reconcileInactive ? "default" : "outline"}
          disabled={!canReconcile}
          onClick={() => onReconcileInactiveChange(!reconcileInactive)}
        >
          {reconcileInactive
            ? "Back to normal entry"
            : "Reconcile inactive entries"}
        </Button>
      </div>

      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          recalculate.mutate({ fromDate, toDate });
        }}
      >
        <label className="flex flex-col gap-1 text-sm">
          Sale date from
          <Input
            type="date"
            value={fromDate}
            onChange={(event) => setFromDate(event.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          Sale date to
          <Input
            type="date"
            value={toDate}
            onChange={(event) => setToDate(event.target.value)}
          />
        </label>

        <Button
          type="submit"
          variant="outline"
          disabled={!fromDate || !toDate || recalculate.isPending}
        >
          {recalculate.isPending ? "Queuing..." : "Recalculate dairy trays"}
        </Button>
      </form>

      {recalculate.data && recalculate.data.operations.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Queued:{" "}
          {recalculate.data.operations
            .map(
              (operation) =>
                `paper #${operation.paperId} (operation #${operation.operationId})`,
            )
            .join(", ")}
          . Follow progress in each paper&apos;s propagation status.
        </p>
      )}
    </section>
  );
}
