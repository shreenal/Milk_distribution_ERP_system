import { useQuery } from "@tanstack/react-query";

import { clientTraysApi } from "../api/client-trays.api";

export function useClientTrays(sheetId: number | null) {
  return useQuery({
    queryKey: ["client-trays", "sheet", sheetId],
    queryFn: () => {
      if (sheetId === null) {
        throw new Error("Sheet ID is required");
      }

      return clientTraysApi.getSheet(sheetId);
    },
    enabled: sheetId !== null,
    // The concurrency token (CT-9) must stay the one the user's edits were
    // made against. A background refetch on focus/reconnect would swap in a
    // newer token and rows under unsaved edits. Reloads happen explicitly
    // (after a save, a 409, or a mode switch).
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
