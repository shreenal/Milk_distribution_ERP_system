import { useMutation, useQueryClient } from "@tanstack/react-query";

import { banksApi } from "../api/banks.api";
import type { CreateBankRequest } from "../types/banks.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateBank() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateBankRequest) => banksApi.create(data),

    // Returning the promise keeps the mutation pending until the list is
    // refreshed, so the modal closes onto up-to-date data.
    onSuccess: (bank) => {
      toast.add({
        type: "success",
        title: "Bank created",
        description: `"${bank.name}" was added.`,
      });

      return queryClient.invalidateQueries({
        queryKey: ["banks"],
      });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create bank",
        description: getApiErrorMessage(error, "Failed to create bank."),
      });
    },
  });
}
