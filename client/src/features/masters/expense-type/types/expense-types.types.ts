/** Mirrors the backend `master_expense_type` row returned by /api/expense-types. */
export interface ExpenseType {
  id: number;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateExpenseTypeRequest {
  name: string;
  is_active?: boolean;
}

export interface UpdateExpenseTypeRequest {
  name?: string;
  is_active?: boolean;
}

export type ExpenseTypesListResponse = ExpenseType[];
