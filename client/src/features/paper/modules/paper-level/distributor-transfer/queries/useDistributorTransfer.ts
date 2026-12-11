import { useQuery } from "@tanstack/react-query";

import { distributorTransferApi } from "../api/distributor-transfer.api";

export const useDistributorTransfer = (paperId: number) => {
  return useQuery({
    queryKey: ["distributor-transfer", paperId],
    queryFn: () => distributorTransferApi.getPaper(paperId),
    enabled: !!paperId,
  });
};
