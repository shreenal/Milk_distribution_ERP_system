import { useState, useMemo } from "react";
import { OrderUnitTypesTable } from "../components/OrderUnitTypesTable";
import { OrderUnitTypeModal } from "../components/OrderUnitTypeModal";
import { MasterSearch } from "../../shared/components/MasterSearch";

import { useOrderUnitTypes } from "../queries/useOrderUnitTypes";

import { useCreateOrderUnitType } from "../mutations/useCreateOrderUnitType";
import { useUpdateOrderUnitType } from "../mutations/useUpdateOrderUnitType";
import { useDeleteOrderUnitType } from "../mutations/useDeleteOrderUnitType";

import type {
  OrderUnitType,
  CreateOrderUnitTypeRequest,
} from "../types/order-unit-types.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";

export default function OrderUnitTypesPage() {
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [itemToDelete, setItemToDelete] = useState<OrderUnitType | null>(null);

  const { data, isLoading, isError, isFetching, error, refetch } =
    useOrderUnitTypes();

  const createItem = useCreateOrderUnitType();
  const updateItem = useUpdateOrderUnitType();
  const deleteItem = useDeleteOrderUnitType();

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

    return items.filter((item) => item.name.toLowerCase().includes(term));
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

  const handleSubmit = async (data: CreateOrderUnitTypeRequest) => {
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
        title="Order Unit Types"
        description="Manage order unit type master records."
        // action={
        //   <Button onClick={handleAdd}>
        //     <Plus className="mr-2 size-4" />
        //     Add Order Unit Type
        //   </Button>
        // }
        action={
          <MasterAddButton label="Add Order Unit Type" onClick={handleAdd} />
        }
      />

      <MasterSearch
        value={search}
        onChange={setSearch}
        placeholder="Search order unit types..."
      />

      {/* {isLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading order unit types...
        </div>
      ) : isError && !data ? (
        <div className="space-y-3 p-6 text-center">
          <p className="text-destructive">
            {getApiErrorMessage(error, "Failed to load order unit types.")}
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
        loadingMessage="Loading order unit types..."
        errorMessage="Failed to load order unit types."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <OrderUnitTypesTable
          orderUnitTypes={filteredItems}
          onEdit={handleEdit}
          onDelete={handleDelete}
          isDeleting={deleteItem.isPending}
        />
      </MasterPageState>

      <OrderUnitTypeModal
        open={isModalVisible}
        orderUnitType={editingItem}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete order unit type"
        description={`Delete "${itemToDelete?.name ?? ""}"? This cannot be undone. An order unit type used by product order units cannot be deleted.`}
        isPending={deleteItem.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setItemToDelete(null)}
      />
    </div>
  );
}
