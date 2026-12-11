import { useMutation, useQueryClient } from "@tanstack/react-query";

import { employeesApi } from "../api/employees.api";
import type { CreateEmployeeRequest } from "../types/employees.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateEmployeeRequest) => employeesApi.create(data),

    // Returning the promise keeps the mutation pending until the list is
    // refreshed, so the modal closes onto up-to-date data.
    onSuccess: (employee) => {
      toast.add({
        type: "success",
        title: "Employee created",
        description: `"${employee.name}" was added.`,
      });

      return queryClient.invalidateQueries({
        queryKey: ["employees"],
      });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create employee",
        description: getApiErrorMessage(error, "Failed to create employee."),
      });
    },
  });
}
