import type {
  DeliverySession,
  OrderPaperStatus,
} from "@/features/paper/types/paper.types";

export type ClientTrayColumnNode = {
  headerName: string;
  field?: string;
  editable?: boolean;
  pinned?: string;
  children?: ClientTrayColumnNode[];
};

export type ClientTrayRow = {
  clientId: number;
  clientName: string;
  [field: string]: string | number;
};

export type ClientTrayTotal = {
  opening: number;
  taken: number;
  returned: number;
  closing: number;
};

export type ClientTrayTotals = {
  totalClients: number;
  [key: string]: number | ClientTrayTotal;
};

export type ClientTrayGrid = {
  columns: ClientTrayColumnNode[];
  rows: ClientTrayRow[];
  totals: ClientTrayTotals;
};

export type ClientTraysWorkflow = {
  status: OrderPaperStatus;
  editable: boolean;
};

export type ClientTraysSheet = {
  id: number;
  order_paper_id: number;
  group_id: number;
  created_at: string;
  updated_at: string;
  // Concurrency token (CT-15): sent back as `expectedUpdatedAt` on save.
  client_trays_updated_at: string | null;
  delivery_session: DeliverySession;
  no_operation: boolean;
  order_morning_entry_saved_at: string | null;
  order_items_updated_at: string | null;
  collections_updated_at: string | null;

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

export type ClientTraysResponse = {
  sheet: ClientTraysSheet;
  workflow: ClientTraysWorkflow;
  milkTrayGrid: ClientTrayGrid;
  nonMilkTrayGrid: ClientTrayGrid;
};

export type ClientTrayCategory = "MILK" | "NON_MILK";

export type SaveTrayReturnEntry = {
  clientId: number;
  trayTypeId: number;
  category: ClientTrayCategory;
  returned: number;
};

export type SaveClientTraysResponse = {
  success: true;
  message: string;
  // CT-5.14: unchanged (and still null) when the save changed nothing.
  clientTraysUpdatedAt: string | null;
};

export type RecalculateClientTraysResponse = {
  papersQueued: number;
  fromDate: string;
  toDate: string;
  operations: { paperId: number; operationId: number }[];
};
