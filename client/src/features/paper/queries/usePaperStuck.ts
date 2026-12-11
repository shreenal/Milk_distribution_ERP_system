// usePaperStuck.ts
import { useQuery } from "@tanstack/react-query";

import { paperApi } from "../api/paper.api";
import { paperKeys } from "./paper-keys";

// PA-5.11: papers not finalized whose sale date is more than `days` ago.
export function usePaperStuck(days: number) {
  return useQuery({
    queryKey: paperKeys.stuck(days),
    queryFn: () => paperApi.getStuck(days),
  });
}
