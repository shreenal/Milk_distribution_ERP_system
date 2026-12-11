import { useId, useState } from "react";

import { Button } from "@/shared/components/ui/button";
import type { AvailableOrderProduct } from "../types/orders.types";

type OrdersProductSelectorProps = {
  products: AvailableOrderProduct[];
  disabled?: boolean;
  onAddProduct: (productId: number) => void;
};

export function OrdersProductSelector({
  products,
  disabled = false,
  onAddProduct,
}: OrdersProductSelectorProps) {
  // Two selectors share the page, so the id must be unique per instance.
  const selectId = useId();

  const [selectedProductId, setSelectedProductId] = useState<number | "">("");

  function handleAdd() {
    if (selectedProductId === "") {
      return;
    }

    onAddProduct(selectedProductId);
    setSelectedProductId("");
  }

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={selectId} className="sr-only">
        Add product
      </label>

      <select
        id={selectId}
        value={selectedProductId}
        onChange={(event) => {
          setSelectedProductId(
            event.target.value === "" ? "" : Number(event.target.value),
          );
        }}
        disabled={disabled}
        className="h-9 min-w-64 rounded-md border bg-background px-3 text-sm"
      >
        <option value="">Add product…</option>

        {products.map((product) => (
          <option key={product.id} value={product.id}>
            {product.code ?? `#${product.id}`} — {product.packaging_size}
            {product.packaging_unit}
          </option>
        ))}
      </select>

      <Button
        type="button"
        className="h-9"
        onClick={handleAdd}
        disabled={disabled || selectedProductId === ""}
      >
        Add
      </Button>
    </div>
  );
}
