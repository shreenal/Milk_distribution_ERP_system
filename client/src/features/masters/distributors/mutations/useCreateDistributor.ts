import { useMutation, useQueryClient } from "@tanstack/react-query";

import { distributorsApi } from "../api/distributors.api";
import type { CreateDistributorRequest } from "../types/distributors.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateDistributor() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateDistributorRequest) =>
      distributorsApi.create(data),

    onSuccess: (distributor) => {
      toast.add({
        type: "success",
        title: "Distributor created",
        description: `"${distributor.name}" was added.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["distributors"] }),
        queryClient.invalidateQueries({ queryKey: ["distributors-active"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create distributor",
        description: getApiErrorMessage(error, "Failed to create distributor."),
      });
    },
  });
}
