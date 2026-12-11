import type { CashSummary } from "../types/cash-settlement.types";

type CashSettlementSummaryProps = {
  summary: CashSummary;
  reopened: boolean;
};

function money(value: number) {
  return `₹${value.toFixed(2)}`;
}

function SummaryItem({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border bg-background p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-mono text-sm font-semibold">{money(value)}</dd>
    </div>
  );
}

export function CashSettlementSummary({
  summary,
  reopened,
}: CashSettlementSummaryProps) {
  const reopenedSummary =
    "reconciliationDifference" in summary ? summary : null;
  const initialSummary = "directCollectionCash" in summary ? summary : null;

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <div>
        <h3 className="font-semibold">Cash summary</h3>
        <p className="text-sm text-muted-foreground">
          All values are calculated by the server from the saved sections.
        </p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryItem label="Total route cash" value={summary.totalRouteCash} />
        <SummaryItem
          label="Total route expenses"
          value={summary.totalRouteExpenses}
        />
        <SummaryItem
          label="Total route net cash"
          value={summary.totalRouteNetCash}
        />
        <SummaryItem label="Total deposits" value={summary.totalDeposits} />

        {reopened && reopenedSummary ? (
          <>
            <SummaryItem
              label="Historical route denominations"
              value={reopenedSummary.historicalRouteDenominationCash}
            />
            <SummaryItem
              label="Historical direct collections"
              value={reopenedSummary.historicalDirectCollectionCash}
            />
            <SummaryItem
              label="Historical cash on hand"
              value={reopenedSummary.historicalCashOnHand}
            />
            <SummaryItem
              label="Revised cash on hand"
              value={reopenedSummary.revisedCashOnHand}
            />
            <SummaryItem
              label="Reconciliation difference"
              value={reopenedSummary.reconciliationDifference}
            />
          </>
        ) : initialSummary ? (
          <>
            <SummaryItem
              label="Direct collection cash"
              value={initialSummary.directCollectionCash}
            />
            <SummaryItem
              label="Office cash"
              value={initialSummary.officeCash}
            />
            <SummaryItem
              label="Cash in hand after deposits"
              value={initialSummary.cashInHandAfterDeposits}
            />
          </>
        ) : null}
      </dl>
    </section>
  );
}
