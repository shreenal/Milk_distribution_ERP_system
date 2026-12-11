import { useMutation } from "@tanstack/react-query";

import { toast } from "@/shared/components/ui/toast";

import { extractErrorMessage } from "@/features/paper/utils/error";

import { clientTraysApi } from "../api/client-trays.api";

export function useRecalculateClientTrays() {
  return useMutation({
    mutationFn: ({ fromDate, toDate }: { fromDate: string; toDate: string }) =>
      clientTraysApi.recalculateRange(fromDate, toDate),

    onSuccess: (result) => {
      // Runs in the background and does not touch any sheet's token, so
      // the open sheet is not reloaded under the user's edits.
      toast.add({
        title: "Recalculation queued",
        description: `${result.papersQueued} paper(s) from ${result.fromDate} to ${result.toDate} are being recalculated in the background.`,
        type: "success",
      });
    },

    onError: (error) => {
      toast.add({
        title: "Recalculation failed",
        description: extractErrorMessage(
          error,
          "Failed to queue recalculation",
        ),
        type: "error",
      });
    },
  });
}
