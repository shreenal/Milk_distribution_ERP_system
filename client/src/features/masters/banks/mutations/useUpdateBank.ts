import { useMutation, useQueryClient } from "@tanstack/react-query";

import { banksApi } from "../api/banks.api";
import type { UpdateBankRequest } from "../types/banks.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateBank() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateBankRequest }) =>
      banksApi.update(id, data),

    // The ["banks"] prefix also covers ["banks", "active"] and ["banks", id].
    onSuccess: (bank) => {
      toast.add({
        type: "success",
        title: "Bank updated",
        description: `"${bank.name}" was saved.`,
      });

      return queryClient.invalidateQueries({
        queryKey: ["banks"],
      });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update bank",
        description: getApiErrorMessage(error, "Failed to update bank."),
      });
    },
  });
}
