import { useMutation, useQueryClient } from "@tanstack/react-query";

import { banksApi } from "../api/banks.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteBank() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => banksApi.delete(id),

    onSuccess: () => {
      toast.add({
        type: "success",
        title: "Bank deleted",
      });

      return queryClient.invalidateQueries({
        queryKey: ["banks"],
      });
    },

    onError: (error) => {
      // 409: the bank is referenced by cash bank deposits (FK restrict).
      const hint =
        getApiErrorStatus(error) === 409
          ? " Mark the bank as inactive instead."
          : "";

      toast.add({
        type: "error",
        title: "Could not delete bank",
        description: `${getApiErrorMessage(error, "Failed to delete bank.")}${hint}`,
      });
    },
  });
}
