import { useMutation, useQueryClient } from "@tanstack/react-query";

import { distributorsApi } from "../api/distributors.api";
import type { UpdateDistributorRequest } from "../types/distributors.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateDistributor() {
  const queryClient = useQueryClient();

  return useMutation({
    // The id is passed with the save, so the page can share one CRUD scaffold
    // and no longer has to create the mutation for the id being edited.
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: UpdateDistributorRequest;
    }) => distributorsApi.update(id, data),

    // The ["distributors"] prefix also covers ["distributors", id].
    onSuccess: (distributor) => {
      toast.add({
        type: "success",
        title: "Distributor updated",
        description: `"${distributor.name}" was saved.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["distributors"] }),
        queryClient.invalidateQueries({ queryKey: ["distributors-active"] }),
        // Product configuration embeds distributor names.
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
        queryClient.invalidateQueries({ queryKey: ["clients"] }),
        queryClient.invalidateQueries({ queryKey: ["client-categories"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update distributor",
        description: getApiErrorMessage(error, "Failed to update distributor."),
      });
    },
  });
}
