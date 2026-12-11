import { useMutation, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/shared/components/ui/toast";
import { getApiErrorMessage } from "@/shared/api/error";

import { collectionsApi } from "../api/collections.api";
import type {
  SaveAdminCollectionEntry,
  SaveCollectionsPayload,
  SaveCollectionsResponse,
  SaveMorningCollectionEntry,
  SaveNightCollectionEntry,
} from "../types/collections.types";

export type SaveCollectionsVariables<TEntry> = {
  sheetId: number;
  // The token the screen last loaded (CD-9.1).
  expectedUpdatedAt: string | null;
  milkEntries: TEntry[];
  nonMilkEntries: TEntry[];
};

type SaveCall<TEntry> = (
  sheetId: number,
  payload: SaveCollectionsPayload<TEntry>,
) => Promise<SaveCollectionsResponse>;

/**
 * CD-9.2: ONE token per sheet, shared by both categories and all phases. The
 * milk and non-milk saves therefore cannot run in parallel (the second would
 * be stale): they run one after the other, each using the token returned by
 * the previous save. A category with nothing to save is skipped.
 */
function useSavePhase<TEntry>(
  saveMilk: SaveCall<TEntry>,
  saveNonMilk: SaveCall<TEntry>,
  successTitle: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      sheetId,
      expectedUpdatedAt,
      milkEntries,
      nonMilkEntries,
    }: SaveCollectionsVariables<TEntry>) => {
      let token = expectedUpdatedAt;

      for (const [save, entries] of [
        [saveMilk, milkEntries],
        [saveNonMilk, nonMilkEntries],
      ] as const) {
        if (entries.length === 0) {
          continue;
        }

        const result = await save(sheetId, {
          entries,
          expectedUpdatedAt: token,
        });

        token = result.collectionsUpdatedAt;
      }

      return token;
    },

    onSuccess: () => {
      toast.add({ title: successTitle, type: "success" });
    },

    onError: (error) => {
      // 409 carries the "data has changed, refresh" message; 400 carries the
      // business-rule message (CD-5, CD-6.2).
      toast.add({
        title: "Save failed",
        description: getApiErrorMessage(error, "Failed to save collections"),
        type: "error",
      });
    },

    // Always reload: after a failure the screen may be stale, and after a
    // partial failure (milk saved, non-milk not) the token has moved.
    onSettled: (_data, _error, variables) => {
      void queryClient.invalidateQueries({
        queryKey: ["collections", "sheet", variables.sheetId],
      });
    },
  });
}

export function useSaveNightCollections() {
  return useSavePhase<SaveNightCollectionEntry>(
    collectionsApi.saveMilkNight,
    collectionsApi.saveNonMilkNight,
    "Night collections saved",
  );
}

export function useSaveMorningCollections() {
  return useSavePhase<SaveMorningCollectionEntry>(
    collectionsApi.saveMilkMorning,
    collectionsApi.saveNonMilkMorning,
    "Morning collections saved",
  );
}

export function useSaveAdminCollections() {
  return useSavePhase<SaveAdminCollectionEntry>(
    collectionsApi.saveMilkAdmin,
    collectionsApi.saveNonMilkAdmin,
    "Admin collections saved",
  );
}
