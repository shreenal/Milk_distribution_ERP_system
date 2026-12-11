import type {
  OrderPaperStatus,
  DeliverySession,
  SupplyCategory,
} from "@/features/paper/types/paper.types";

export type { SupplyCategory };

export type PurchaseVarianceSeverity =
  "NONE" | "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

// PD-43 / PD-44
export type PurchaseVarianceStatus =
  "MATCHED" | "SHORTFALL" | "SURPLUS" | "UNPLANNED_ALLOCATION";

export type PurchaseColumn = {
  headerName: string;
  field?: string;
  productId?: number;
  editable?: boolean;
  children: PurchaseColumn[];
};

// PD-48
export type PurchaseRateStatus = "OK" | "MISSING_CONFIGURATION";

// PD-22 / PD-39 / PD-4: per-cell metadata (`product_{id}_meta`).
export type PurchaseCellMeta = {
  entryId: number | null;
  // true once a purchase decision (including an explicit 0) is saved
  tracked: boolean;
  // FROZEN for saved entries, LIVE for pre-filled defaults
  rateType: "FROZEN" | "LIVE";
  rateStatus: PurchaseRateStatus;
  rateIssue: string | null;
  // the CURRENT allocation: echoed back on save (PD-4)
  sourceAllocationId: number | null;
  sourceAllocatedQty: number | null;
  // the allocation the saved entry was made against
  snapshotAllocationId: number | null;
  snapshotAllocatedQty: number | null;
};

export type PurchaseVarianceMetadata = {
  allocatedQty: number;
  purchasedQty: number;
  hasVariance: boolean;
  variance: number;
  variancePercentage: number | null;
  signedVariancePercentage: number | null;
  fulfillmentPercentage: number | null;
  status: PurchaseVarianceStatus;
  severity: PurchaseVarianceSeverity;
  shortfallWarning: boolean;
};

// Row fields: product_{id}, product_{id}_rate, _amount, _stale, _variance,
// _meta (backend), and product_{id}_deleted (frontend-only, "remove entry").
export type PurchaseRow = {
  vehicleId: number;
  vehicleName: string | null;
  deliverySession: DeliverySession;
  estimatedTotalAmount?: number;
  persistedTotalAmount?: number;
  [key: string]:
    | string
    | number
    | boolean
    | null
    | undefined
    | PurchaseVarianceMetadata
    | PurchaseCellMeta;
};

// PD-45 / PD-46: estimated (unsaved defaults) and persisted (saved) never merge.
export type PurchaseTotals = {
  estimatedTotalAmount: number;
  persistedTotalAmount: number;
};

export type PurchaseGridItem = {
  distributor: {
    id: number;
    name: string;
  };

  category: SupplyCategory;

  brand: {
    id: number;
    name: string;
  };

  columns: PurchaseColumn[];

  rows: PurchaseRow[];

  totals: PurchaseTotals;
};

export type PurchaseGrid = {
  purchases: PurchaseGridItem[];
};

export type PurchaseWorkflow = {
  status: OrderPaperStatus;
  editable: boolean;
};

// PD-7: a saved entry that cannot be drawn in any grid cell.
export type OrphanedPurchaseEntry = {
  entryId: number;
  vehicleId: number;
  vehicleName: string;
  distributorId: number;
  distributorName: string;
  category: SupplyCategory;
  productId: number;
  productName: string;
  deliverySession: DeliverySession;
  purchasedQty: number;
  // PD-82: the frozen basic (GST-exclusive) rate.
  purchaseRate: number;
  // PD-82: the total including GST (taxable + GST).
  purchaseAmount: number;
};

// PD-38 / PD-61
export type PurchaseZeroAllocation = {
  noAllocations: boolean;
  signedOffAt: string | null;
  signOffRequired: boolean;
};

export type PurchaseResponse = {
  workflow: PurchaseWorkflow;
  // PD-82 / PD-84: amounts include GST. The grid "Amount" is the total
  // (taxable + GST) and "Rate" is the basic, GST-exclusive rate.
  taxExclusive: boolean;
  gstApplied: boolean;
  hasPurchaseEntries: boolean;
  hasStaleRows: boolean;
  // PD-41: informational, never blocks
  hasCriticalShortfall: boolean;
  // PD-47
  morningAllocationPending: boolean;
  zeroAllocation: PurchaseZeroAllocation;
  orphanedEntries: OrphanedPurchaseEntry[];
  // PD-12: send back as `expectedUpdatedAt`. null until the first save.
  purchasePaperUpdatedAt: string | null;
  totals: PurchaseTotals;
  purchases: PurchaseGridItem[];
};

export type SavePurchaseEntry = {
  vehicleId: number;
  deliverySession: DeliverySession;
  distributorId: number;
  category: SupplyCategory;
  productId: number;
  purchasedQty: number | null;
  // PD-4: the allocation the client saw (required for an already-saved cell).
  sourceAllocationId?: number;
  sourceAllocatedQty?: number;
};

export type SavePurchasePayload = {
  entries: SavePurchaseEntry[];
  // PD-12: required on every write. Explicit null only before the first save.
  expectedUpdatedAt: string | null;
  // PD-5: ordinary deletion is by saved entry id.
  deletedEntryIds?: number[];
  // PD-10 (ADMIN): cannot be combined with entries / deletedEntryIds / reevaluateTrays.
  purgeAll?: boolean;
  purgeScope?: "PAPER";
  // PD-34 (ADMIN)
  reevaluateTrays?: boolean;
  // PD-41: logged, not stored
  shortfallComment?: string;
  // logged (purge / tray re-evaluation)
  reason?: string;
};

export type IgnoredPurchaseEntry = {
  vehicleId: number;
  deliverySession: DeliverySession;
  distributorId: number;
  category: SupplyCategory;
  productId: number;
  // PD-3 / PD-48 / PD-63
  reason:
    | "NOT_ALLOCATED_AND_NOT_SAVED"
    | "MISSING_CONFIGURATION"
    | "UNCHANGED_EXCEEDS_ALLOCATION";
};

export type ShortfallWarning = {
  entry: string;
  allocatedQty: number;
  purchasedQty: number;
  signedVariancePercentage: number | null;
  severity: PurchaseVarianceSeverity;
};

// PD-57
export type SavePurchaseResponse = {
  success: boolean;
  changed: boolean;
  purchasePaperUpdatedAt: string | null;
  deletedEntryIds: number[];
  ignoredEntries: IgnoredPurchaseEntry[];
  shortfallWarnings: ShortfallWarning[];
};

// PD-23
export type RecalculatePurchaseRatesPayload = {
  expectedUpdatedAt: string | null;
  reason: string;
  dryRun?: boolean;
};

export type PurchaseRateRecalculationTotals = {
  oldAmount: number;
  newAmount: number;
  difference: number;
};

export type PurchaseRateRecalculationDistributor = {
  distributorId: number;
  distributorName: string;
  entriesChanged: number;
  oldAmount: number;
  newAmount: number;
  difference: number;
};

export type RecalculatePurchaseRatesResponse = {
  success: boolean;
  dryRun: boolean;
  changed: boolean;
  purchasePaperUpdatedAt: string | null;
  // Entries written: 0 on a dry run.
  recalculatedEntries: number;
  // Entries the recalculation changes (set on a dry run too).
  entriesChanged: number;
  totals: PurchaseRateRecalculationTotals;
  distributors: PurchaseRateRecalculationDistributor[];
};

// PD-38 / PD-66
export type SignOffZeroAllocationPayload = {
  expectedUpdatedAt: string | null;
};

export type SignOffZeroAllocationResponse = {
  success: boolean;
  changed: boolean;
  purchasePaperUpdatedAt: string | null;
  signedOffAt: string;
};
