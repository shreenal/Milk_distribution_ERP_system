// Re-export value and type
// Option B: Standard export syntax
import type {
  DeliverySession,
  OrderPaperStatus,
} from "@/features/paper/types/paper.types";

export type OrdersColumn = {
  headerName: string;
  field?: string;
  productId?: number;
  editable?: boolean;
  children: OrdersColumn[];
};

export type OrdersRow = {
  clientId: number;
  clientName: string;
  billAmount: number;
  [field: string]: string | number | undefined;
};

export type OrdersGrid = {
  columns: OrdersColumn[];
  rows: OrdersRow[];
  totals: {
    totalClients: number;
    totalBillAmount: number;
  };
};

export type OrdersWorkflow = {
  status: OrderPaperStatus;
  editable: boolean;
};

export type OrdersSheet = {
  id: number;
  order_paper_id: number;
  group_id: number;
  created_at: string;
  updated_at: string;
  // OD-3.4 / OD-13.6: set once a morning save has stored delivered quantities.
  order_morning_entry_saved_at: string | null;
  order_items_updated_at: string | null;
  master_group: {
    id: number;
    name: string;
    vehicle_id: number | null;
    is_active: boolean;
    created_at: string;
    updated_at: string;
    delivery_session: DeliverySession;
  };
  order_paper: {
    id: number;
    order_date: string;
    status: OrderPaperStatus;
    night_entry_submitted_at: string | null;
    morning_entry_submitted_at: string | null;
    finalized_at: string | null;
    reopened_at: string | null;
    reopen_reason: string | null;
    created_at: string;
    updated_at: string;
    sale_date: string;
  };
};

export type OrdersResponse = {
  sheet: OrdersSheet;
  workflow: OrdersWorkflow;
  // OD-12.1: the concurrency token. Send it back as expectedUpdatedAt.
  itemsUpdatedAt: string | null;
  milkGrid: OrdersGrid;
  nonMilkGrid: OrdersGrid;
};

export type SaveNightOrderEntry = {
  clientId: number;
  productId: number;
  orderedQty: number;
};

export type SaveMorningOrderEntry = {
  clientId: number;
  productId: number;
  deliveredQty: number;
};

export type SaveOrdersResponse = {
  success: true;
  message: string;
  // OD-12.4: the new token (unchanged for a no-op save).
  itemsUpdatedAt: string | null;
};

// OD-17: ADMIN-only reprice of the delivered lines of a REOPENED paper
// (POST /orders/paper/:paperId/reprice).
export type RepriceOrdersPayload = {
  reason: string;
  // true = compute and report the differences, write nothing.
  dryRun?: boolean;
};

export type RepriceOrdersClient = {
  clientId: number;
  clientName: string;
  linesChanged: number;
  oldAmount: number;
  newAmount: number;
  difference: number;
};

export type RepriceOrdersTotals = {
  oldAmount: number;
  newAmount: number;
  difference: number;
};

export type RepriceOrdersResponse = {
  success: true;
  dryRun: boolean;
  changed: boolean;
  paperId: number;
  saleDate: string;
  linesChecked: number;
  linesChanged: number;
  totals: RepriceOrdersTotals;
  clients: RepriceOrdersClient[];
};

export type AddOrderProductPayload = {
  productId: number;
  expectedUpdatedAt: string | null;
};

export type OrderProductCategory = "MILK" | "NON_MILK";

export type AvailableOrderProduct = {
  id: number;
  name: string;
  hsn_code: string | null;
  code: string | null;
  brand_id: number;
  product_group_id: number;
  product_type_id: number | null;
  packaging_type_id: number | null;
  packaging_size: string;
  packaging_unit: string;
  is_active: boolean;
  show_by_default: boolean;
  display_order: number | null;
  created_at: string;
  updated_at: string;
  gst_percentage: string;

  master_brand: {
    id: number;
    name: string;
  };

  master_product_group: {
    id: number;
    name: string;
    category: "MILK" | "NON_MILK";
  };

  master_product_type: {
    id: number;
    name: string;
  } | null;

  master_packaging_type: {
    id: number;
    name: string;
  } | null;
};
