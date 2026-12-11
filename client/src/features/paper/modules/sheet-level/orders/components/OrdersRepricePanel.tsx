import { useState } from "react";

import { Button } from "@/shared/components/ui/button";
import { Label } from "@/shared/components/ui/label";
import { Textarea } from "@/shared/components/ui/textarea";
import { toast } from "@/shared/components/ui/toast";
import { extractErrorMessage } from "@/features/paper/utils/error";

import { useRepriceOrders } from "../mutations/useRepriceOrders";
import type { RepriceOrdersResponse } from "../types/orders.types";

const rupees = (value: number) =>
  value.toLocaleString("en-IN", { style: "currency", currency: "INR" });

type OrdersRepricePanelProps = {
  paperId: number;
  // True while the page holds unsaved local edits.
  disabled: boolean;
};

// OD-17: re-prices the delivered lines at the rates that apply on the paper's
// sale date. Render for ADMIN only, on a REOPENED paper (the backend enforces
// both). Nothing is written until a preview has been seen or the admin
// confirms the change.
export function OrdersRepricePanel({
  paperId,
  disabled,
}: OrdersRepricePanelProps) {
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<RepriceOrdersResponse | null>(null);

  const reprice = useRepriceOrders();

  const trimmedReason = reason.trim();
  const busy = reprice.isPending || disabled;

  const run = (dryRun: boolean) => {
    reprice.mutate(
      { paperId, payload: { reason: trimmedReason, dryRun } },
      {
        onSuccess: (data) => {
          setResult(data);

          if (dryRun) {
            toast.add({
              title:
                data.linesChanged === 0
                  ? "Preview: no line would change"
                  : `Preview: ${data.linesChanged} line${
                      data.linesChanged === 1 ? "" : "s"
                    } would change`,
              type: "info",
            });
            return;
          }

          toast.add({
            title: data.changed
              ? "Orders repriced"
              : "No line needed a new rate",
            description: data.changed
              ? `${data.linesChanged} line${
                  data.linesChanged === 1 ? "" : "s"
                } updated.`
              : undefined,
            type: data.changed ? "success" : "info",
          });
        },
        onError: (error) => {
          setResult(null);
          toast.add({
            title: "Reprice failed. Nothing was changed",
            description: extractErrorMessage(error, "Please try again."),
            type: "error",
          });
        },
      },
    );
  };

  return (
    <section className="space-y-3 rounded-lg border p-4 text-sm">
      <div>
        <h3 className="text-base font-semibold">Reprice delivered lines</h3>

        <p className="text-xs text-muted-foreground">
          {disabled
            ? "Save or discard your edits before repricing."
            : "Applies the rates of the paper's sale date to the delivered quantities. Preview first: a missing rate stops the whole change."}
        </p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="orders-reprice-reason">Reason (required)</Label>

        <Textarea
          id="orders-reprice-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={1000}
          disabled={busy}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy || trimmedReason === ""}
          onClick={() => run(true)}
        >
          Preview changes
        </Button>

        <Button
          type="button"
          size="sm"
          disabled={busy || trimmedReason === ""}
          onClick={() => run(false)}
        >
          Apply reprice
        </Button>
      </div>

      {result && (
        <div className="space-y-2 border-t pt-3">
          <p className="text-xs text-muted-foreground">
            {result.dryRun ? "Preview (nothing was written)" : "Result"} ·{" "}
            {result.linesChanged} of {result.linesChecked} line
            {result.linesChecked === 1 ? "" : "s"} changed
          </p>

          <div className="flex flex-wrap gap-x-6 gap-y-1 tabular-nums">
            <span>Before: {rupees(result.totals.oldAmount)}</span>
            <span>After: {rupees(result.totals.newAmount)}</span>
            <span>Difference: {rupees(result.totals.difference)}</span>
          </div>

          {result.clients.length > 0 && (
            <ul className="space-y-1">
              {result.clients.map((client) => (
                <li
                  key={client.clientId}
                  className="flex flex-wrap justify-between gap-x-4 tabular-nums"
                >
                  <span className="min-w-0 truncate">{client.clientName}</span>

                  <span>
                    {client.linesChanged} line
                    {client.linesChanged === 1 ? "" : "s"} ·{" "}
                    {rupees(client.difference)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
