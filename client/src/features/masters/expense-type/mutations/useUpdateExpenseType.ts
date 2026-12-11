import { useMutation, useQueryClient } from "@tanstack/react-query";

import { expenseTypesApi } from "../api/expense-types.api";
import type { UpdateExpenseTypeRequest } from "../types/expense-types.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateExpenseType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: UpdateExpenseTypeRequest;
    }) => expenseTypesApi.update(id, data),

    // The ["expense-types"] prefix also covers ["expense-types", "active"] and ["expense-types", id].
    onSuccess: (expenseType) => {
      toast.add({
        type: "success",
        title: "Expense type updated",
        description: `"${expenseType.name}" was saved.`,
      });

      return queryClient.invalidateQueries({
        queryKey: ["expense-types"],
      });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update expense type",
        description: getApiErrorMessage(
          error,
          "Failed to update expense type.",
        ),
      });
    },
  });
}
