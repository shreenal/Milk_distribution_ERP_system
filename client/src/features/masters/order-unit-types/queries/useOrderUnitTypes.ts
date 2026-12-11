import { useQuery } from "@tanstack/react-query";

import { orderUnitTypesApi } from "../api/order-unit-types.api";

export function useOrderUnitTypes() {
  return useQuery({
    queryKey: ["order-unit-types"],
    queryFn: () => orderUnitTypesApi.getAll(),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 10,
  });
}

export function useOrderUnitTypeById(id: number | null) {
  return useQuery({
    queryKey: ["order-unit-types", id],
    queryFn: () => orderUnitTypesApi.getById(id!),
    enabled: id !== null,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 10,
  });
}
