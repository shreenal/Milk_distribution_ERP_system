import { useMutation, useQueryClient } from "@tanstack/react-query";

import { getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";
import { extractErrorMessage } from "@/features/paper/utils/error";

import { dairyTraysApi, keepsEditsOn409 } from "../api/dairy-trays.api";
import type {
  DairyTrayResponse,
  SaveDairyTrayPayload,
} from "../types/dairy-trays.types";

export function useSaveDairyTrays() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      paperId,
      payload,
      reconcileInactive,
    }: {
      paperId: number;
      payload: SaveDairyTrayPayload;
      reconcileInactive?: boolean;
    }) => dairyTraysApi.save(paperId, payload, reconcileInactive),

    onSuccess: (result, variables) => {
      const queryKey = ["dairy-trays", "paper", variables.paperId];

      queryClient.setQueryData<DairyTrayResponse>(queryKey, (current) =>
        current
          ? {
              ...current,
              dairyTraysUpdatedAt: result.dairyTraysUpdatedAt,
            }
          : current,
      );

      void queryClient.invalidateQueries({
        queryKey,
      });

      if (!result.changed) {
        toast.add({
          title: "No changes saved",
          description: "The returns already match what is stored.",
          type: "info",
        });
        return;
      }

      toast.add({
        title: variables.reconcileInactive
          ? "Dairy tray reconciliation saved"
          : "Dairy tray returns saved",
        description: result.message,
        type: "success",
      });
    },

    onError: (error, variables) => {
      // Timeout and return-discrepancy 409s changed nothing: no reload.
      if (getApiErrorStatus(error) === 409 && !keepsEditsOn409(error)) {
        void queryClient.invalidateQueries({
          queryKey: ["dairy-trays", "paper", variables.paperId],
        });
      }

      toast.add({
        title: "Dairy tray save failed",
        description: extractErrorMessage(error, "Failed to save dairy trays"),
        type: "error",
      });
    },
  });
}
