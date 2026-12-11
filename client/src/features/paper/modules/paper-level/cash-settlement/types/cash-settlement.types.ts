import type { OrderPaperStatus } from "@/features/paper/types/paper.types";

export type CashSettlementPermissions = {
  canEditRouteExpenses: boolean;
  canEditRouteDenominations: boolean;
  canEditDirectCollections: boolean;
  canEditBankDeposits: boolean;
};

export type CashSettlementWorkflow = {
  status: OrderPaperStatus;
  permissions: CashSettlementPermissions;
};

export type CashSettlementPaper = {
  id: number;
  order_date: string;
  sale_date: string;
  status: OrderPaperStatus;
  night_entry_submitted_at: string | null;
  morning_entry_submitted_at: string | null;
  finalized_at: string | null;
  reopened_at: string | null;
  reopen_reason: string | null;
  created_at: string;
  updated_at: string;
};

export type RouteSettlement = {
  sheetId: number;
  routeName: string;
  routeCash: number;
  expenseTotal: number;
  routeNetCash: number;
  denominationTotal: number;
  difference: number;
};

export type RouteExpense = {
  id: number;
  sheetId: number;
  routeName: string;
  expenseTypeId: number;
  expenseTypeName: string;
  amount: number;
};

export type DenominationValues = {
  note2000: number;
  note500: number;
  note200: number;
  note100: number;
  note50: number;
  note20: number;
  note10: number;
  coins: number;
};

export type RouteDenomination = DenominationValues & {
  sheetId: number;
  routeName: string;
  denominationTotal: number;
};

export type DirectCollection = DenominationValues & {
  id: number;
  employeeId: number;
  employeeName: string;
  collectionAmount: number;
};

export type BankDeposit = DenominationValues & {
  id: number;
  bankId: number;
  bankName: string;
  depositAmount: number;
};

export type CashSummaryBase = {
  totalRouteCash: number;
  totalRouteExpenses: number;
  totalRouteNetCash: number;
  totalDeposits: number;
};

export type CashSummaryInitial = CashSummaryBase & {
  directCollectionCash: number;
  officeCash: number;
  cashInHandAfterDeposits: number;
};

export type CashSummaryReopened = CashSummaryBase & {
  historicalRouteDenominationCash: number;
  historicalDirectCollectionCash: number;
  revisedOfficeCash: number;
  revisedCashOnHand: number;
  historicalCashOnHand: number;
  reconciliationDifference: number;
};

export type CashSummary = CashSummaryInitial | CashSummaryReopened;

export type CashSubmission = {
  ready: boolean;
  routeMismatches: string[];
  depositProblems: string[];
};

export type CashSettlementView = {
  paper: CashSettlementPaper;
  workflow: CashSettlementWorkflow;
  cashSettlementUpdatedAt: string;
  routeSettlements: RouteSettlement[];
  routeExpenses: RouteExpense[];
  routeDenominations: RouteDenomination[];
  directCollections: DirectCollection[];
  bankDeposits: BankDeposit[];
  summary: CashSummary;
  submission: CashSubmission;
};

export type RouteExpenseEntry = {
  id?: number;
  sheetId: number;
  expenseTypeId: number;
  amount: number;
};

export type RouteDenominationEntry = DenominationValues & {
  sheetId: number;
};

export type DirectCollectionEntry = DenominationValues & {
  employeeId: number;
};

export type BankDepositEntry = DenominationValues & {
  id?: number;
  bankId: number;
};

export type RouteExpenseDraft = RouteExpenseEntry & {
  draftKey: string;
  routeName: string;
  expenseTypeName: string;
};

export type RouteDenominationDraft = RouteDenominationEntry & {
  routeName: string;
};

export type DirectCollectionDraft = DirectCollectionEntry & {
  draftKey: string;
  id?: number;
  employeeName: string;
};

export type BankDepositDraft = BankDepositEntry & {
  draftKey: string;
  bankName: string;
};

export type SaveRouteExpensesPayload = {
  expenses: RouteExpenseEntry[];
  deletedExpenseIds?: number[];
  expectedUpdatedAt: string | null;
};

export type SaveRouteDenominationsPayload = {
  denominations: RouteDenominationEntry[];
  expectedUpdatedAt: string | null;
};

export type SaveDirectCollectionsPayload = {
  directCollections: DirectCollectionEntry[];
  deletedEmployeeIds?: number[];
  expectedUpdatedAt: string | null;
};

export type SaveBankDepositsPayload = {
  bankDeposits: BankDepositEntry[];
  deletedDepositIds?: number[];
  expectedUpdatedAt: string | null;
};

export type SaveCashSettlementResponse = Omit<
  CashSettlementView,
  "paper" | "workflow"
> & {
  success: true;
  changed: boolean;
};

export type DenominationField = keyof DenominationValues;

export const DENOMINATION_FIELDS: {
  key: DenominationField;
  label: string;
  isCount: boolean;
}[] = [
  { key: "note2000", label: "₹2,000 notes", isCount: true },
  { key: "note500", label: "₹500 notes", isCount: true },
  { key: "note200", label: "₹200 notes", isCount: true },
  { key: "note100", label: "₹100 notes", isCount: true },
  { key: "note50", label: "₹50 notes", isCount: true },
  { key: "note20", label: "₹20 notes", isCount: true },
  { key: "note10", label: "₹10 notes", isCount: true },
  { key: "coins", label: "Coins (₹)", isCount: false },
];

export const EMPTY_DENOMINATIONS: DenominationValues = {
  note2000: 0,
  note500: 0,
  note200: 0,
  note100: 0,
  note50: 0,
  note20: 0,
  note10: 0,
  coins: 0,
};
