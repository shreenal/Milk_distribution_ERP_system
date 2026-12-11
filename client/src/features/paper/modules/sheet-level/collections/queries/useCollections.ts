import { useQuery } from "@tanstack/react-query";

import { collectionsApi } from "../api/collections.api";

export function useCollections(sheetId: number | null) {
  return useQuery({
    queryKey: ["collections", "sheet", sheetId],

    queryFn: () => {
      if (sheetId === null) {
        throw new Error("Sheet ID is required");
      }

      return collectionsApi.getSheet(sheetId);
    },

    enabled: sheetId !== null,

    // CD-8.5: the token must not change under unsaved edits, so the sheet is
    // not refetched on window focus or reconnect (as Orders, OD-12.10).
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
