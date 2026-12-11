export interface TrayBrand {
  id: number;
  name: string;
}

export interface TrayType {
  id: number;
  color: string;
  description: string | null;
  is_active: boolean;
  brand_id: number;
  created_at: string;
  updated_at: string;
  master_brand: TrayBrand;
}

export type TrayTypesList = TrayType[];

export interface CreateTrayTypeInput {
  color: string;
  /** null clears the description on update. */
  description?: string | null;
  brand_id: number;
  is_active?: boolean;
}

export interface UpdateTrayTypeInput extends Partial<CreateTrayTypeInput> {}

export interface ProductTrayRule {
  id: number;
  product_group_id: number | null;
  brand_id: number | null;
  product_type_id: number | null;
  packaging_type_id: number | null;
  tray_type_id: number;
  applies_to_packaging: boolean;
  is_active: boolean;
  master_brand?: TrayBrand | null;
  master_product_group?: { id: number; name: string } | null;
  master_product_type?: { id: number; name: string } | null;
  master_packaging_type?: { id: number; name: string } | null;
  master_tray_type?: TrayType;
}

export interface CreateTrayRuleRequest {
  product_group_id?: number | null;
  brand_id?: number | null;
  product_type_id?: number | null;
  packaging_type_id?: number | null;
  tray_type_id: number;
  applies_to_packaging?: boolean;
  is_active?: boolean;
}

/** null widens a scope field back to "any"; undefined leaves it unchanged. */
export interface UpdateTrayRuleRequest {
  product_group_id?: number | null;
  brand_id?: number | null;
  product_type_id?: number | null;
  packaging_type_id?: number | null;
  tray_type_id?: number;
  applies_to_packaging?: boolean;
  is_active?: boolean;
}
