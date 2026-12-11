import { useMutation, useQueryClient } from "@tanstack/react-query";

import { employeesApi } from "../api/employees.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => employeesApi.delete(id),

    onSuccess: () => {
      toast.add({
        type: "success",
        title: "Employee deleted",
      });

      return queryClient.invalidateQueries({
        queryKey: ["employees"],
      });
    },

    onError: (error) => {
      // 409: the employee is referenced by cash direct collections (FK restrict).
      const hint =
        getApiErrorStatus(error) === 409
          ? " Mark the employee as inactive instead."
          : "";

      toast.add({
        type: "error",
        title: "Could not delete employee",
        description: `${getApiErrorMessage(error, "Failed to delete employee.")}${hint}`,
      });
    },
  });
}
