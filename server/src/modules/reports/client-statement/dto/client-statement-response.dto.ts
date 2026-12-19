export interface ClientStatementRow {
  date: string;

  products: Record<number, number>;

  bill: number;
  // E1: signed adjustment effective on this date.
  adjustment: number;

  cash: number;
  officeCashCollection: number;
  cheque: number;
  online: number;
  bankDeposit: number;
  totalPaid: number;

  dayBalance: number;
  outstanding: number;
}

export interface ClientStatementProduct {
  productId: number;
  productName: string;
  orderUnitName: string;
}

export interface ClientStatementTotals {
  products: Record<number, number>;

  bill: number;
  // E1: signed adjustment effective on this date.
  adjustment: number;

  cash: number;
  officeCashCollection: number;
  cheque: number;
  online: number;
  bankDeposit: number;
  totalPaid: number;

  dayBalance: number;
  outstanding: number;
}

export interface ClientStatementReport {
  client: {
    id: number;
    code: string | null;
    name: string;
    shopName: string | null;
  };

  from: string;
  to: string;

  products: ClientStatementProduct[];

  rows: ClientStatementRow[];

  totals: ClientStatementTotals;

  // Figures of these sale dates are not final yet (paper is REOPENED).
  reopenedSaleDates: string[];
}
