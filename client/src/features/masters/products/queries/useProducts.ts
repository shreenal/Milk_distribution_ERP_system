import { useQuery } from "@tanstack/react-query";
import { productsApi } from "../api/products.api";

export function useProducts() {
  return useQuery({
    queryKey: ["products"],
    queryFn: () => productsApi.getAll(),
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
