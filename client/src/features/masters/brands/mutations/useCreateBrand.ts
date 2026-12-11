import { useMutation, useQueryClient } from "@tanstack/react-query";

import { brandsApi } from "../api/brands.api";
import type { CreateBrandInput } from "../types/brands.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateBrand() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateBrandInput) => brandsApi.create(data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (item) => {
      toast.add({
        type: "success",
        title: "Brand created",
        description: `"${item.name}" was added.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["brands"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create brand",
        description: getApiErrorMessage(error, "Failed to create brand."),
      });
    },
  });
}
