import { useMutation, useQueryClient } from "@tanstack/react-query";

import { clientsApi } from "../api/client.api";
import type { UpdateClientRequest } from "../types/client.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateClient() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateClientRequest }) =>
      clientsApi.update(id, data),

    onSuccess: (client) => {
      toast.add({
        type: "success",
        title: "Client updated",
        description: `"${client.name}" was saved.`,
      });

      return queryClient.invalidateQueries({ queryKey: ["clients"] });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update client",
        description: getApiErrorMessage(error, "Failed to update client."),
      });
    },
  });
}
