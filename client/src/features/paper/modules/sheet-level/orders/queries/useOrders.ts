import { useQuery } from "@tanstack/react-query";

import { ordersApi } from "../api/orders.api";

export function useOrders(sheetId: number | null) {
  return useQuery({
    queryKey: ["orders", "sheet", sheetId],
    queryFn: () => {
      if (sheetId === null) {
        throw new Error("Sheet ID is required");
      }

      return ordersApi.getSheet(sheetId);
    },
    enabled: sheetId !== null,
    // OD-12.2: a save must send the token the user last SAW. A silent
    // background refetch would swap the token under unsaved edits and defeat
    // the stale-data check, so the sheet reloads only on explicit invalidation.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
