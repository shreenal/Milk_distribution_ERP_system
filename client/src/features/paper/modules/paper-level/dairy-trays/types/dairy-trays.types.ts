import type { OrderPaperStatus } from "@/features/paper/types/paper.types";

export type DeliverySession = "NIGHT" | "MORNING";

export type DairyTrayColumn = {
  headerName: string;
  field?: string;
  editable?: boolean;
  pinned?: string;
  children?: DairyTrayColumn[];
};

// DT-3.5: vehicleName is never null (falls back to the vehicle number);
// readOnly is true for an inactive vehicle (DT-8.2, DT-8.5).
export type DairyTrayRow = {
  vehicleId: number;
  vehicleName: string;
  deliverySession: DeliverySession;
  readOnly: boolean;
  [key: string]: string | number | boolean | null;
};

export type DairyTrayTotal = {
  opening: number;
  trays: number;
  returned: number;
  closing: number;
};

export type DairyTrayTotals = {
  totalVehicles: number;
  [key: string]: number | DairyTrayTotal;
};

export type DairyTrayWorkflow = {
  status: OrderPaperStatus;
  editable: boolean;
};

export type DairyTrayPaper = {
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

// GET /dairy-trays/:paperId (DT-3.1). There is no combined `totals` (DT-3.7).
export type DairyTrayResponse = {
  paper: DairyTrayPaper;
  workflow: DairyTrayWorkflow;
  // DT-9.1: concurrency token; null when the paper has no dairy tray header.
  dairyTraysUpdatedAt: string | null;
  columns: DairyTrayColumn[];
  rows: DairyTrayRow[];
  sessionTotals: Record<DeliverySession, DairyTrayTotals>;
};

export type SaveDairyTrayEntry = {
  vehicleId: number;
  trayTypeId: number;
  returned: number;
  deliverySession: DeliverySession;
};

// DT-9.2: expectedUpdatedAt is mandatory.
export type SaveDairyTrayPayload = {
  entries: SaveDairyTrayEntry[];
  expectedUpdatedAt: string | null;
};

// DT-5.9: the new token to use for the next save.
export type SaveDairyTrayResponse = {
  success: boolean;
  // DT-5.13: false when nothing changed (token not moved).
  changed: boolean;
  message: string;
  dairyTraysUpdatedAt: string;
};

// DT-11.1 (ADMIN)
export type RecalculateDairyTraysPayload = {
  fromDate: string;
  toDate: string;
};

export type RecalculateDairyTraysResponse = {
  papersQueued: number;
  fromDate: string;
  toDate: string;
  operations: { paperId: number; operationId: number }[];
};
