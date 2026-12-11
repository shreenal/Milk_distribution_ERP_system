import { useMutation, useQueryClient } from "@tanstack/react-query";

import { clientsApi } from "../api/client.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteClient() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => clientsApi.delete(id),

    onSuccess: () => {
      toast.add({ type: "success", title: "Client deleted" });

      return queryClient.invalidateQueries({ queryKey: ["clients"] });
    },

    onError: (error) => {
      // 409: the client is referenced by orders, collections or trays (FK).
      const hint =
        getApiErrorStatus(error) === 409
          ? " Mark the client as inactive instead."
          : "";

      toast.add({
        type: "error",
        title: "Could not delete client",
        description: `${getApiErrorMessage(error, "Failed to delete client.")}${hint}`,
      });
    },
  });
}
