import { Button } from "@/shared/components/ui/button";

import { DenominationFields } from "./DenominationFields";
import type {
  RouteDenominationDraft,
  RouteSettlement,
} from "../types/cash-settlement.types";
import type { DenominationField } from "../types/cash-settlement.types";

type RouteDenominationsSectionProps = {
  rows: RouteDenominationDraft[];
  settlements: RouteSettlement[];
  editable: boolean;
  isSaving: boolean;
  onChange: (sheetId: number, field: DenominationField, value: number) => void;
  onSave: () => void;
};

export function RouteDenominationsSection({
  rows,
  settlements,
  editable,
  isSaving,
  onChange,
  onSave,
}: RouteDenominationsSectionProps) {
  return (
    <section className="space-y-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Route denominations</h3>
          <p className="text-sm text-muted-foreground">
            Counted cash may differ while editing; route reconciliation is
            checked at submission.
          </p>
        </div>
        <Button type="button" onClick={onSave} disabled={!editable || isSaving}>
          {isSaving ? "Saving..." : "Save route cash"}
        </Button>
      </div>

      <div className="space-y-4">
        {rows.map((row) => {
          const settlement = settlements.find(
            (item) => item.sheetId === row.sheetId,
          );

          return (
            <div className="space-y-3 rounded-md border p-3" key={row.sheetId}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-medium">{row.routeName}</h4>
                  <p className="text-xs text-muted-foreground">
                    Expected net cash: ₹
                    {settlement?.routeNetCash.toFixed(2) ?? "0.00"}
                  </p>
                </div>
                <span className="font-mono text-sm">
                  Counted: ₹{settlement?.denominationTotal.toFixed(2) ?? "0.00"}
                </span>
              </div>
              <DenominationFields
                values={row}
                disabled={!editable}
                idPrefix={`route-${row.sheetId}`}
                onChange={(field, value) => onChange(row.sheetId, field, value)}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}
