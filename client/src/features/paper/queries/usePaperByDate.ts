import { useQuery } from "@tanstack/react-query";

import { paperApi } from "../api/paper.api";
import { nullIfNotFound } from "../utils/error";
import { paperKeys } from "./paper-keys";

// Looks a paper up by sale date. `null` data means no paper exists for it
// (404); any other failure is a query error.
export function usePaperByDate(date: string | null) {
  return useQuery({
    queryKey: paperKeys.byDate(date),
    queryFn: () => {
      if (date === null) {
        throw new Error("Date is required");
      }

      return nullIfNotFound(paperApi.getByDate(date));
    },
    enabled: date !== null,
  });
}
