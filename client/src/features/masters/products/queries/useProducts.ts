import { useQuery } from "@tanstack/react-query";
import { productsApi } from "../api/products.api";
import type { ProductsQuery } from "../types/products.types";

export function useProducts(query: ProductsQuery = {}) {
  return useQuery({
    queryKey: [
      "products",
      "paged",
      query.page ?? 1,
      query.pageSize ?? 50,
      query.search ?? "",
    ],
    queryFn: () => productsApi.getAll(query),
    staleTime: 1000 * 60 * 5, // 5 minutes
    gcTime: 1000 * 60 * 10, // 10 minutes
  });
}

// Nested under ["products"] so one invalidation refreshes every variant.
export function useProductsActive() {
  return useQuery({
    queryKey: ["products", "active"],
    queryFn: () => productsApi.getActive(),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 10,
  });
}

export function useProductById(id: number | null) {
  return useQuery({
    queryKey: ["products", id],
    queryFn: () => productsApi.getById(id!),
    enabled: id !== null,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 10,
  });
}

export function useProductConfiguration(id: number | null) {
  return useQuery({
    queryKey: ["product-configuration", id],
    queryFn: () => productsApi.getConfiguration(id!),
    enabled: id !== null,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 10,
  });
}
