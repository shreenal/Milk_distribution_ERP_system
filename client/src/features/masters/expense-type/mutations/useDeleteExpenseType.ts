import { useMutation, useQueryClient } from "@tanstack/react-query";

import { expenseTypesApi } from "../api/expense-types.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteExpenseType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => expenseTypesApi.delete(id),

    onSuccess: () => {
      toast.add({
        type: "success",
        title: "Expense type deleted",
      });

      return queryClient.invalidateQueries({
        queryKey: ["expense-types"],
      });
    },

    onError: (error) => {
      // 409: the expense type is referenced by route expenses (FK restrict).
      const hint =
        getApiErrorStatus(error) === 409
          ? " Mark the expense type as inactive instead."
          : "";

      toast.add({
        type: "error",
        title: "Could not delete expense type",
        description: `${getApiErrorMessage(error, "Failed to delete expense type.")}${hint}`,
      });
    },
  });
}
