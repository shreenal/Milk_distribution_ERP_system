import { useQuery } from "@tanstack/react-query";

import { ordersApi } from "../api/orders.api";

import type { OrderProductCategory } from "../types/orders.types";

export function useAvailableProducts(category: OrderProductCategory) {
  return useQuery({
    queryKey: ["orders", "available-products", category],
    queryFn: () => ordersApi.getAvailableProducts(category),
    staleTime: 1000 * 60 * 5,
  });
}
