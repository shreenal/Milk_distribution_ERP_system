import { useMutation, useQueryClient } from "@tanstack/react-query";

import { clientsApi } from "../api/client.api";
import type { CreateClientRequest } from "../types/client.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateClient() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateClientRequest) => clientsApi.create(data),

    // The ["clients"] prefix also covers ["clients", "active"] and ["clients", id].
    onSuccess: (client) => {
      toast.add({
        type: "success",
        title: "Client created",
        description: `"${client.name}" was added.`,
      });

      return queryClient.invalidateQueries({ queryKey: ["clients"] });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create client",
        description: getApiErrorMessage(error, "Failed to create client."),
      });
    },
  });
}
