import type { OrderPaperStatus } from "@/features/paper/types/paper.types";

export type CollectionCategory = "MILK" | "NON_MILK";

export type CollectionsColumn = {
  headerName: string;
  field?: string;
  editable?: boolean;
  children?: CollectionsColumn[];
};

// CD-3.8: the admin fields (online, bank deposit, admin total, grand total)
// are projected away by the backend for non-admin callers, so they are
// optional here.
export type CollectionRow = {
  collectionId: number | null;
  clientId: number;
  // CD-3.6: a client may have no code.
  clientCode: string | null;
  clientName: string;

  officeCashCollection: number;
  cashCollection: number;
  chequeCollection: number;
  employeeTotal: number;

  onlineCollection?: number;
  bankDeposit?: number;
  adminTotal?: number;
  grandTotal?: number;
};

export type CollectionTotals = {
  totalClients: number;

  officeCashCollection: number;
  cashCollection: number;
  chequeCollection: number;
  employeeTotal: number;

  onlineCollection?: number;
  bankDeposit?: number;
  adminTotal?: number;
  grandTotal?: number;
};

export type CollectionGrid = {
  columns: CollectionsColumn[];
  rows: CollectionRow[];
  totals: CollectionTotals;
};

export type CollectionsWorkflow = {
  status: OrderPaperStatus;

  permissions: {
    canEditNightCollections: boolean;
    canEditMorningCollections: boolean;
    canEditAdminCollections: boolean;
    canFinalize: boolean;
  };
};

// CD-3.1: lean projection, not the raw order_sheet row.
export type CollectionsSheet = {
  id: number;
  orderPaperId: number;
  groupId: number;
  groupName: string;
};

export type CollectionsResponse = {
  sheet: CollectionsSheet;
  workflow: CollectionsWorkflow;
  // CD-9: concurrency token. null = never saved.
  collectionsUpdatedAt: string | null;
  milkCollectionGrid: CollectionGrid;
  nonMilkCollectionGrid: CollectionGrid;
};

export type SaveNightCollectionEntry = {
  clientId: number;
  officeCashCollection: number;
};

export type SaveMorningCollectionEntry = {
  clientId: number;
  cashCollection: number;
  chequeCollection: number;
};

export type SaveAdminCollectionEntry = {
  clientId: number;
  onlineCollection: number;
  bankDeposit: number;
};

// CD-9.1: expectedUpdatedAt is required on every save. Explicit null is only
// valid for the first save on a sheet whose token has never been set.
export type SaveCollectionsPayload<TEntry> = {
  entries: TEntry[];
  expectedUpdatedAt: string | null;
};

export type SaveNightCollectionsPayload =
  SaveCollectionsPayload<SaveNightCollectionEntry>;
export type SaveMorningCollectionsPayload =
  SaveCollectionsPayload<SaveMorningCollectionEntry>;
export type SaveAdminCollectionsPayload =
  SaveCollectionsPayload<SaveAdminCollectionEntry>;

// CD-4.1 / CD-4.2
export type SaveCollectionsResponse = {
  success: boolean;
  // CD-4.1: false for a no-op save (token unchanged).
  changed: boolean;
  message: string;
  collectionsUpdatedAt: string | null;
  totals: CollectionTotals;
};
