import { useQuery } from "@tanstack/react-query";

import { distributorProductPrioritiesApi } from "../api/distributor-product-priorities.api";

export function useDistributorProductPriorities() {
  return useQuery({
    queryKey: ["distributor-product-priorities"],
    queryFn: () => distributorProductPrioritiesApi.getAll(),
  });
}

export function useActiveDistributorProductPriorities() {
  return useQuery({
    queryKey: ["distributor-product-priorities", "active"],
    queryFn: () => distributorProductPrioritiesApi.getActive(),
  });
}

export function useDistributorProductPriority(id: number | null) {
  return useQuery({
    queryKey: ["distributor-product-priorities", id],
    queryFn: () => distributorProductPrioritiesApi.getById(id!),
    enabled: id !== null,
  });
}

export function useDistributorProductPrioritiesByGroupAndProduct(
  groupId: number | null,
  productId: number | null,
) {
  return useQuery({
    queryKey: [
      "distributor-product-priorities",
      "group",
      groupId,
      "product",
      productId,
    ],
    queryFn: () =>
      distributorProductPrioritiesApi.getByGroupAndProduct(
        groupId!,
        productId!,
      ),
    enabled: groupId !== null && productId !== null,
  });
}
