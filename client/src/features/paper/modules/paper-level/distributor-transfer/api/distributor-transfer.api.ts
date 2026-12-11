import { http } from "@/shared/api/http";

import type {
  DistributorTransferResponse,
  GenerateDistributorTransferPayload,
} from "../types/distributor-transfer.types";

export const distributorTransferApi = {
  async getPaper(paperId: number) {
    const response = await http.get<DistributorTransferResponse>(
      `/api/distributor-transfer/${paperId}`,
    );

    return response.data;
  },

  // Generation is a write with a mandatory concurrency token. The backend
  // only allows it while the paper is REOPENED.
  async generate(paperId: number, payload: GenerateDistributorTransferPayload) {
    const response = await http.post<DistributorTransferResponse>(
      `/api/distributor-transfer/${paperId}/generate`,
      payload,
    );

    return response.data;
  },
};
