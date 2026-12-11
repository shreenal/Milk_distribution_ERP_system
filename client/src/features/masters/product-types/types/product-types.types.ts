import type { Brand } from "../../brands/types/brands.types";

/** The product-type endpoints include the raw brand row (no dairy). */
export type ProductTypeBrand = Omit<Brand, "master_dairy">;

export interface ProductType {
  id: number;
  brand_id: number;
  name: string;
  created_at: string;
  master_brand: ProductTypeBrand;
}

export interface CreateProductTypeRequest {
  brand_id: number;
  name: string;
}

export interface UpdateProductTypeRequest extends Partial<CreateProductTypeRequest> {}

export type ProductTypesListResponse = ProductType[];
