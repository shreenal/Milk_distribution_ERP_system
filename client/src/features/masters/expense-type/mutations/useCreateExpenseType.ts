import { useMutation, useQueryClient } from "@tanstack/react-query";

import { expenseTypesApi } from "../api/expense-types.api";
import type { CreateExpenseTypeRequest } from "../types/expense-types.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateExpenseType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateExpenseTypeRequest) =>
      expenseTypesApi.create(data),

    // Returning the promise keeps the mutation pending until the list is
    // refreshed, so the modal closes onto up-to-date data.
    onSuccess: (expenseType) => {
      toast.add({
        type: "success",
        title: "Expense type created",
        description: `"${expenseType.name}" was added.`,
      });

      return queryClient.invalidateQueries({
        queryKey: ["expense-types"],
      });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create expense type",
        description: getApiErrorMessage(
          error,
          "Failed to create expense type.",
        ),
      });
    },
  });
}
