export interface PackagingType {
  id: number;
  name: string;
  created_at: string;
}

export interface CreatePackagingTypeRequest {
  name: string;
}

export interface UpdatePackagingTypeRequest {
  name?: string;
}

export type PackagingTypesListResponse = PackagingType[];
