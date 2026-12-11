import { RefreshCw } from "lucide-react";

import { Button } from "@/shared/components/ui/button";

type CashSettlementToolbarProps = {
  status: string;
  onRefresh: () => void;
  isRefreshing: boolean;
};

export function CashSettlementToolbar({
  status,
  onRefresh,
  isRefreshing,
}: CashSettlementToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold">Cash Settlement</h2>
        <p className="text-sm text-muted-foreground">
          Reconcile route cash, direct collections, and bank deposits.
        </p>
      </div>

      <div className="flex items-center gap-2">
        <span className="rounded-md border px-2 py-1 text-xs font-medium text-muted-foreground">
          {status}
        </span>
        <Button
          type="button"
          variant="outline"
          onClick={onRefresh}
          disabled={isRefreshing}
        >
          <RefreshCw className="mr-2 size-4" />
          {isRefreshing ? "Refreshing..." : "Refresh"}
        </Button>
      </div>
    </div>
  );
}
