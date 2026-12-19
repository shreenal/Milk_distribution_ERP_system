import { useState, useMemo } from "react";
import { OrderUnitTypesTable } from "../components/OrderUnitTypesTable";
import { OrderUnitTypeModal } from "../components/OrderUnitTypeModal";
import { MasterSearch } from "../../shared/components/MasterSearch";

import { useOrderUnitTypes } from "../queries/useOrderUnitTypes";

import { useCreateOrderUnitType } from "../mutations/useCreateOrderUnitType";
import { useUpdateOrderUnitType } from "../mutations/useUpdateOrderUnitType";
import { useDeleteOrderUnitType } from "../mutations/useDeleteOrderUnitType";
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";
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

  const { data, isLoading, isError, isFetching, error, refetch } =
    useOrderUnitTypes();

  const createItem = useCreateOrderUnitType();
  const updateItem = useUpdateOrderUnitType();
  const deleteItem = useDeleteOrderUnitType();

  const items = data ?? [];

  const isSubmitting = createItem.isPending || updateItem.isPending;

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) {
      return items;
    }

    return items.filter((item) => item.name.toLowerCase().includes(term));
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
  } = useMasterCrud<OrderUnitType, CreateOrderUnitTypeRequest>({
    items,
    create: (values) => createItem.mutateAsync(values),
    update: (id, values) => updateItem.mutateAsync({ id, data: values }),
    remove: (id) => deleteItem.mutateAsync(id),
    isSubmitting,
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Order Unit Types"
        description="Manage order unit type master records."
        action={
          <MasterAddButton label="Add Order Unit Type" onClick={handleAdd} />
        }
      />

      <MasterSearch
        value={search}
        onChange={setSearch}
        placeholder="Search order unit types..."
      />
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
        onCancel={cancelDelete}
      />
    </div>
  );
}
