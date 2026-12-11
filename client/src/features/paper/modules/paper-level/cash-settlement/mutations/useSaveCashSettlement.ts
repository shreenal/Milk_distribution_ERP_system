import { useMutation, useQueryClient } from "@tanstack/react-query";

import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";
import { extractErrorMessage } from "@/features/paper/utils/error";

import { cashSettlementApi } from "../api/cash-settlement.api";
import type {
  CashSettlementView,
  SaveBankDepositsPayload,
  SaveCashSettlementResponse,
  SaveDirectCollectionsPayload,
  SaveRouteDenominationsPayload,
  SaveRouteExpensesPayload,
} from "../types/cash-settlement.types";

export type SaveVariables =
  | {
      section: "route-expenses";
      paperId: number;
      payload: SaveRouteExpensesPayload;
    }
  | {
      section: "route-denominations";
      paperId: number;
      payload: SaveRouteDenominationsPayload;
    }
  | {
      section: "direct-collections";
      paperId: number;
      payload: SaveDirectCollectionsPayload;
    }
  | {
      section: "bank-deposits";
      paperId: number;
      payload: SaveBankDepositsPayload;
    };

export type SaveOptions = {
  // Called before the cache is updated, so the screen can tell its own write
  // from a change made by someone else.
  onSaved?: (
    result: SaveCashSettlementResponse,
    variables: SaveVariables,
  ) => void;
  // Called when a 409 means the data changed under the user (stale token,
  // exhausted serialization retry). Not called for the timeout 409.
  onConflict?: () => void;
};

// The server message of the timeout 409 (CS-10.7): nothing was saved and the
// data did not change, so the screen keeps the user's edits.
const TIMEOUT_MESSAGE_PART = "took too long and nothing was saved";

function saveSection(variables: SaveVariables) {
  switch (variables.section) {
    case "route-expenses":
      return cashSettlementApi.saveRouteExpenses(
        variables.paperId,
        variables.payload,
      );
    case "route-denominations":
      return cashSettlementApi.saveRouteDenominations(
        variables.paperId,
        variables.payload,
      );
    case "direct-collections":
      return cashSettlementApi.saveDirectCollections(
        variables.paperId,
        variables.payload,
      );
    case "bank-deposits":
      return cashSettlementApi.saveBankDeposits(
        variables.paperId,
        variables.payload,
      );
  }
}

export function useSaveCashSettlement(options: SaveOptions = {}) {
  const queryClient = useQueryClient();

  return useMutation<SaveCashSettlementResponse, unknown, SaveVariables>({
    mutationFn: saveSection,
    onSuccess: (result, variables) => {
      options.onSaved?.(result, variables);

      const queryKey = ["cash-settlement", "paper", variables.paperId];

      // CS-11.1: every save returns the complete recalculated view and token.
      queryClient.setQueryData<CashSettlementView>(queryKey, (current) =>
        current
          ? {
              ...current,
              ...result,
            }
          : current,
      );

      toast.add({
        title: result.changed ? "Cash settlement saved" : "No changes to save",
        description: result.changed
          ? "The cash settlement was recalculated successfully."
          : "The submitted values already match the saved data.",
        type: result.changed ? "success" : "info",
      });
    },
    onError: (error, variables) => {
      const isConflict = getApiErrorStatus(error) === 409;
      const isTimeout =
        isConflict &&
        getApiErrorMessage(error, "").includes(TIMEOUT_MESSAGE_PART);

      // CS-18.6: reload and discard edits on every 409 that means the data
      // changed; keep them on the timeout 409 and on 400.
      if (isConflict && !isTimeout) {
        void queryClient.invalidateQueries({
          queryKey: ["cash-settlement", "paper", variables.paperId],
        });
        options.onConflict?.();
      }

      toast.add({
        title: "Cash settlement save failed",
        description: extractErrorMessage(
          error,
          "Failed to save cash settlement",
        ),
        type: "error",
      });
    },
  });
}
