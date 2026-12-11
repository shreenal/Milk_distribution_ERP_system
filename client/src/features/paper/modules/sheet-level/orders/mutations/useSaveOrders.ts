import { useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";

import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

import { ordersApi } from "../api/orders.api";

import type {
  AddOrderProductPayload,
  SaveMorningOrderEntry,
  SaveNightOrderEntry,
} from "../types/orders.types";

// OD-12.2 / OD-12.9: the 409s that mean the sheet changed under the user's
// edits: the stale token, the unique-key race (OD-6.12) and an exhausted
// serialization retry (OD-6.2). A timeout 409 ("nothing was saved") is not in
// this list: nothing changed, so the user's edits are kept.
const STALE_DATA_PREFIXES = [
  "Order data has changed since you last loaded it",
  "Another save changed this sheet at the same time",
  "Your request conflicted with another update",
];

type UseSaveOrdersOptions = {
  onSaveSuccess?: () => void;
  // The user's unsaved edits were made against data that has since changed.
  onStale?: () => void;
};

// Some conflicts (e.g. the client-tray return discrepancy, OD-6.13) carry a
// details[] list that the shared message helper does not show.
function describeError(error: unknown): string {
  const message = getApiErrorMessage(error);

  if (!axios.isAxiosError(error)) {
    return message;
  }

  const details = (error.response?.data as { details?: unknown } | undefined)
    ?.details;

  if (!Array.isArray(details) || details.length === 0) {
    return message;
  }

  return `${message}: ${details
    .map((d) => (typeof d === "string" ? d : JSON.stringify(d)))
    .join("; ")}`;
}

function isStaleConflict(error: unknown): boolean {
  return (
    getApiErrorStatus(error) === 409 &&
    STALE_DATA_PREFIXES.some((prefix) =>
      getApiErrorMessage(error).startsWith(prefix),
    )
  );
}

export function useSaveOrders(options: UseSaveOrdersOptions = {}) {
  const queryClient = useQueryClient();

  const sheetKey = (sheetId: number) => ["orders", "sheet", sheetId] as const;

  const reportError = (title: string, sheetId: number, error: unknown) => {
    toast.add({
      type: "error",
      title,
      description: describeError(error),
    });

    // Reload so the next attempt carries the current token; the unsaved
    // edits must be re-applied (the backend message says so).
    if (isStaleConflict(error)) {
      options.onStale?.();
      void queryClient.invalidateQueries({ queryKey: sheetKey(sheetId) });
    }
  };

  const saveNight = useMutation({
    mutationFn: ({
      sheetId,
      entries,
      expectedUpdatedAt,
    }: {
      sheetId: number;
      entries: SaveNightOrderEntry[];
      expectedUpdatedAt: string | null;
    }) => ordersApi.saveNightEntries(sheetId, entries, expectedUpdatedAt),

    // Returned promise keeps the mutation pending until the sheet (and its
    // new token) has been reloaded.
    onSuccess: async (data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: sheetKey(variables.sheetId),
      });

      options.onSaveSuccess?.();
      toast.add({ type: "success", title: data.message });
    },

    onError: (error, variables) =>
      reportError("Night orders not saved", variables.sheetId, error),
  });

  const saveMorning = useMutation({
    mutationFn: ({
      sheetId,
      entries,
      expectedUpdatedAt,
    }: {
      sheetId: number;
      entries: SaveMorningOrderEntry[];
      expectedUpdatedAt: string | null;
    }) => ordersApi.saveMorningEntries(sheetId, entries, expectedUpdatedAt),

    onSuccess: async (data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: sheetKey(variables.sheetId),
      });

      options.onSaveSuccess?.();
      toast.add({ type: "success", title: data.message });
    },

    onError: (error, variables) =>
      reportError("Delivery quantities not saved", variables.sheetId, error),
  });

  // Add and remove return the full refreshed sheet, token included.
  const addProduct = useMutation({
    mutationFn: ({
      sheetId,
      payload,
    }: {
      sheetId: number;
      payload: AddOrderProductPayload;
    }) => ordersApi.addProduct(sheetId, payload),

    onSuccess: (data, variables) => {
      queryClient.setQueryData(sheetKey(variables.sheetId), data);
    },

    onError: (error, variables) =>
      reportError("Product not added", variables.sheetId, error),
  });

  const removeProduct = useMutation({
    mutationFn: ({
      sheetId,
      productId,
      expectedUpdatedAt,
    }: {
      sheetId: number;
      productId: number;
      expectedUpdatedAt: string | null;
    }) => ordersApi.removeProduct(sheetId, productId, expectedUpdatedAt),

    onSuccess: (data, variables) => {
      queryClient.setQueryData(sheetKey(variables.sheetId), data);
    },

    onError: (error, variables) =>
      reportError("Product not removed", variables.sheetId, error),
  });

  return {
    saveNight,
    saveMorning,
    addProduct,
    removeProduct,
  };
}
