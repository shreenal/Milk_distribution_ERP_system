import { useMutation, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/shared/components/ui/toast";

import { extractErrorMessage } from "@/features/paper/utils/error";

import { isReloadConflict } from "../utils/save-conflict";

import { clientTraysApi } from "../api/client-trays.api";
import type {
  ClientTraysResponse,
  SaveTrayReturnEntry,
} from "../types/client-trays.types";

export function useSaveClientTrays() {
  const queryClient = useQueryClient();

  const saveTrayEntries = useMutation({
    mutationFn: ({
      sheetId,
      entries,
      expectedUpdatedAt,
      reconcileInactive,
    }: {
      sheetId: number;
      entries: SaveTrayReturnEntry[];
      expectedUpdatedAt: string | null;
      reconcileInactive?: boolean;
    }) =>
      clientTraysApi.saveTrayEntries(
        sheetId,
        entries,
        expectedUpdatedAt,
        reconcileInactive,
      ),

    onSuccess: (result, variables) => {
      const queryKey = ["client-trays", "sheet", variables.sheetId];

      // CT-9.4: take the new token straight from the save response so an
      // immediate second save never uses the old one, then reload the rows.
      queryClient.setQueryData<ClientTraysResponse>(queryKey, (current) =>
        current
          ? {
              ...current,
              sheet: {
                ...current.sheet,
                client_trays_updated_at: result.clientTraysUpdatedAt,
              },
            }
          : current,
      );

      void queryClient.invalidateQueries({ queryKey });

      toast.add({
        title: "Client trays saved",
        description: result.message,
        type: "success",
      });
    },

    onError: (error, variables) => {
      // CT-9.7: reload only when the sheet changed under the user (stale
      // token, race, retries exhausted). A timeout or a return discrepancy
      // changed nothing, so the sheet stays as it is.
      if (isReloadConflict(error)) {
        void queryClient.invalidateQueries({
          queryKey: ["client-trays", "sheet", variables.sheetId],
        });
      }

      toast.add({
        title: "Save failed",
        description: extractErrorMessage(error, "Failed to save client trays"),
        type: "error",
      });
    },
  });

  return {
    saveTrayEntries,
  };
}
