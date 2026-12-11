/** Mirrors the backend `master_bank` row returned by /api/banks. */
export interface Bank {
  id: number;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateBankRequest {
  name: string;
  is_active?: boolean;
}

export interface UpdateBankRequest {
  name?: string;
  is_active?: boolean;
}

export type BanksListResponse = Bank[];
