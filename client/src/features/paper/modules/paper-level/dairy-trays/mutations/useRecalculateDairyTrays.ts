import { useMutation } from "@tanstack/react-query";

import { toast } from "@/shared/components/ui/toast";
import { extractErrorMessage } from "@/features/paper/utils/error";

import { dairyTraysApi } from "../api/dairy-trays.api";

export function useRecalculateDairyTrays() {
  return useMutation({
    mutationFn: ({ fromDate, toDate }: { fromDate: string; toDate: string }) =>
      dairyTraysApi.recalculateRange({ fromDate, toDate }),

    onSuccess: (result) => {
      toast.add({
        title: "Dairy tray recalculation queued",
        description: `${result.papersQueued} paper(s) from ${result.fromDate} to ${result.toDate} are being recalculated in the background.`,
        type: "success",
      });
    },

    onError: (error) => {
      toast.add({
        title: "Dairy tray recalculation failed",
        description: extractErrorMessage(
          error,
          "Failed to queue dairy tray recalculation",
        ),
        type: "error",
      });
    },
  });
}
