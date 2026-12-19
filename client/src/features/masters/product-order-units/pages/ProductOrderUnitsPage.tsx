import { useState, useMemo } from "react";
import { ProductOrderUnitsTable } from "../components/ProductOrderUnitsTable";
import { ProductOrderUnitModal } from "../components/ProductOrderUnitModal";
import { MasterSearch } from "../../shared/components/MasterSearch";
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";
import { useProductOrderUnits } from "../queries/useProductOrderUnits";

import { useCreateProductOrderUnit } from "../mutations/useCreateProductOrderUnit";
import { useUpdateProductOrderUnit } from "../mutations/useUpdateProductOrderUnit";
import { useDeleteProductOrderUnit } from "../mutations/useDeleteProductOrderUnit";

import type {
  ProductOrderUnit,
  CreateProductOrderUnitRequest,
} from "../types/product-order-units.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";

export default function ProductOrderUnitsPage() {
  const [search, setSearch] = useState("");

  const { data, isLoading, isError, isFetching, error, refetch } =
    useProductOrderUnits();

  const createItem = useCreateProductOrderUnit();
  const updateItem = useUpdateProductOrderUnit();
  const deleteItem = useDeleteProductOrderUnit();

  const items = data ?? [];
  const isSubmitting = createItem.isPending || updateItem.isPending;

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) {
      return items;
    }

    return items.filter(
      (item) =>
        (item.order_unit_type?.name ?? "").toLowerCase().includes(term) ||
        String(item.units_per_order_unit).includes(term) ||
        String(item.pricing_quantity).includes(term) ||
        item.pricing_unit.toLowerCase().includes(term),
    );
  }, [items, search]);

  const {
    editingItem,
    isModalVisible,
    itemToDelete,
    handleAdd,
    handleEdit,
    handleSubmit,
    handleCloseModal,
    handleDelete,
    handleConfirmDelete,
    cancelDelete,
  } = useMasterCrud<ProductOrderUnit, CreateProductOrderUnitRequest>({
    items,
    create: (values) => createItem.mutateAsync(values),
    update: (id, values) => updateItem.mutateAsync({ id, data: values }),
    remove: (id) => deleteItem.mutateAsync(id),
    isSubmitting,
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Product Order Units"
        description="Manage product order unit master records."
        action={
          <MasterAddButton label="Add Product Order Unit" onClick={handleAdd} />
        }
      />

      <MasterSearch
        value={search}
        onChange={setSearch}
        placeholder="Search product order units..."
      />
      <MasterPageState
        isLoading={isLoading}
        isError={isError && !data}
        error={error}
        loadingMessage="Loading product order units..."
        errorMessage="Failed to load product order units."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <ProductOrderUnitsTable
          productOrderUnits={filteredItems}
          onEdit={handleEdit}
          onDelete={handleDelete}
          isDeleting={deleteItem.isPending}
        />
      </MasterPageState>

      <ProductOrderUnitModal
        open={isModalVisible}
        productOrderUnit={editingItem}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete product order unit"
        description="Delete this product order unit? This cannot be undone. A product order unit used by products cannot be deleted."
        isPending={deleteItem.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
