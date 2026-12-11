import { useMutation, useQueryClient } from "@tanstack/react-query";

import { distributorTransferApi } from "../api/distributor-transfer.api";

export function useGenerateDistributorTransfer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      paperId,
      expectedUpdatedAt,
    }: {
      paperId: number;
      expectedUpdatedAt: string | null;
    }) => distributorTransferApi.generate(paperId, { expectedUpdatedAt }),

    onSuccess: (data, variables) => {
      queryClient.setQueryData(
        ["distributor-transfer", variables.paperId],
        data,
      );
    },
  });
}
