import { useMutation, useQueryClient } from "@tanstack/react-query";

import { employeesApi } from "../api/employees.api";
import type { UpdateEmployeeRequest } from "../types/employees.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateEmployeeRequest }) =>
      employeesApi.update(id, data),

    // The ["employees"] prefix also covers ["employees", "active"] and ["employees", id].
    onSuccess: (employee) => {
      toast.add({
        type: "success",
        title: "Employee updated",
        description: `"${employee.name}" was saved.`,
      });

      return queryClient.invalidateQueries({
        queryKey: ["employees"],
      });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update employee",
        description: getApiErrorMessage(error, "Failed to update employee."),
      });
    },
  });
}
