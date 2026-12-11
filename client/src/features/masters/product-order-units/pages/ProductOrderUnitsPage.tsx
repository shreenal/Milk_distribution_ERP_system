import { useState, useMemo } from "react";
import { ProductOrderUnitsTable } from "../components/ProductOrderUnitsTable";
import { ProductOrderUnitModal } from "../components/ProductOrderUnitModal";
import { MasterSearch } from "../../shared/components/MasterSearch";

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
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [itemToDelete, setItemToDelete] = useState<ProductOrderUnit | null>(
    null,
  );

  const { data, isLoading, isError, isFetching, error, refetch } =
    useProductOrderUnits();

  const createItem = useCreateProductOrderUnit();
  const updateItem = useUpdateProductOrderUnit();
  const deleteItem = useDeleteProductOrderUnit();

  const items = data ?? [];

  const editingItem = items.find((item) => item.id === editingId) ?? null;

  // If the record being edited disappears (e.g. deleted elsewhere), close the
  // dialog instead of silently switching it to "Add" mode.
  const isModalVisible =
    isModalOpen && (editingId === null || editingItem !== null);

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

  const handleAdd = () => {
    setEditingId(null);
    setIsModalOpen(true);
  };

  const handleEdit = (id: number) => {
    setEditingId(id);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
  };

  const handleCloseModal = () => {
    if (isSubmitting) {
      return;
    }

    closeModal();
  };

  const handleSubmit = async (data: CreateProductOrderUnitRequest) => {
    try {
      if (editingId === null) {
        await createItem.mutateAsync(data);
      } else {
        await updateItem.mutateAsync({ id: editingId, data });
      }
    } catch {
      // The mutation hook already showed the error; keep the modal open so
      // the user's input is not lost.
      return;
    }

    closeModal();
  };

  const handleDelete = (id: number) => {
    setItemToDelete(items.find((item) => item.id === id) ?? null);
  };

  const handleConfirmDelete = async () => {
    if (!itemToDelete) {
      return;
    }

    try {
      await deleteItem.mutateAsync(itemToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setItemToDelete(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Product Order Units"
        description="Manage product order unit master records."
        // action={
        //   <Button onClick={handleAdd}>
        //     <Plus className="mr-2 size-4" />
        //     Add Product Order Unit
        //   </Button>
        // }
        action={
          <MasterAddButton label="Add Product Order Unit" onClick={handleAdd} />
        }
      />

      <MasterSearch
        value={search}
        onChange={setSearch}
        placeholder="Search product order units..."
      />

      {/* {isLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading product order units...
        </div>
      ) : isError && !data ? (
        <div className="space-y-3 p-6 text-center">
          <p className="text-destructive">
            {getApiErrorMessage(error, "Failed to load product order units.")}
          </p>

          <Button
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            Retry
          </Button>
        </div>
      ) : ( */}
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
        description={`Delete this product order unit? This cannot be undone. A product order unit used by products cannot be deleted.`}
        isPending={deleteItem.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setItemToDelete(null)}
      />
    </div>
  );
}
