import type { RouteSettlement } from "../types/cash-settlement.types";

type RouteSettlementOverviewProps = {
  rows: RouteSettlement[];
};

function money(value: number) {
  return `₹${value.toFixed(2)}`;
}

export function RouteSettlementOverview({
  rows,
}: RouteSettlementOverviewProps) {
  return (
    <section className="space-y-3 rounded-lg border p-4">
      <div>
        <h3 className="font-semibold">Route settlement overview</h3>
        <p className="text-sm text-muted-foreground">
          Route cash and counted cash are calculated from collections, expenses,
          and denominations.
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No routes to display.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-2">Route</th>
                <th className="p-2 text-right">Route cash</th>
                <th className="p-2 text-right">Expenses</th>
                <th className="p-2 text-right">Net cash</th>
                <th className="p-2 text-right">Counted</th>
                <th className="p-2 text-right">Difference</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr className="border-b last:border-0" key={row.sheetId}>
                  <td className="p-2 font-medium">{row.routeName}</td>
                  <td className="p-2 text-right font-mono">
                    {money(row.routeCash)}
                  </td>
                  <td className="p-2 text-right font-mono">
                    {money(row.expenseTotal)}
                  </td>
                  <td className="p-2 text-right font-mono">
                    {money(row.routeNetCash)}
                  </td>
                  <td className="p-2 text-right font-mono">
                    {money(row.denominationTotal)}
                  </td>
                  <td
                    className={`p-2 text-right font-mono ${
                      Math.abs(row.difference) > 0.005
                        ? "font-semibold text-destructive"
                        : "text-emerald-700 dark:text-emerald-400"
                    }`}
                  >
                    {money(row.difference)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
