import type { OrderPaperStatus } from "@/features/paper/types/paper.types";

export type DistributorReference = {
  id: number;
  name: string;
};

export type DistributorTransferRow = {
  [key: string]: number;
};

export type DistributorTransferColumnNode = {
  headerName: string;
  field?: string;
  productId?: number;
  editable?: boolean;
  children: DistributorTransferColumnNode[];
};

export type DistributorTransferGrid = {
  supplierDistributor: DistributorReference;
  ownerDistributor: DistributorReference;

  brand: {
    id: number;
    name: string;
  };

  productGroup: {
    id: number;
    name: string;
  };

  columns: DistributorTransferColumnNode[];
  rows: DistributorTransferRow[];
};

export type DistributorTransferPaper = {
  id: number;
  order_date: string;
  sale_date: string;
  status: OrderPaperStatus;
  updated_at: string;
};
// GET /distributor-transfer/:paperId
export type DistributorTransferResponse = {
  paper: DistributorTransferPaper;
  // The concurrency token (the paper's updated_at). Sent back as
  // `expectedUpdatedAt` on generate: the backend rejects a missing token with
  // 400 and a stale one with 409.
  distributorTransferUpdatedAt: string | null;
  transfers: DistributorTransferGrid[];
};

// POST /distributor-transfer/:paperId/generate
export type GenerateDistributorTransferPayload = {
  expectedUpdatedAt: string | null;
};
