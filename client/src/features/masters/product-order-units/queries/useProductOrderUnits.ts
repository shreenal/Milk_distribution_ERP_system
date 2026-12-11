import { useQuery } from "@tanstack/react-query";

import { productOrderUnitsApi } from "../api/product-order-units.api";

export function useProductOrderUnits() {
  return useQuery({
    queryKey: ["product-order-units"],
    queryFn: () => productOrderUnitsApi.getAll(),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 10,
  });
}

export function useProductOrderUnitById(id: number | null) {
  return useQuery({
    queryKey: ["product-order-units", id],
    queryFn: () => productOrderUnitsApi.getById(id!),
    enabled: id !== null,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 10,
  });
}
