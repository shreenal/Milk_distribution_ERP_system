import { useState, useMemo } from "react";
import { ProductGroupsTable } from "../components/ProductGroupsTable";
import { ProductGroupModal } from "../components/ProductGroupModal";
import { MasterSearch } from "../../shared/components/MasterSearch";

import { useProductGroups } from "../queries/useProductGroups";

import { useCreateProductGroup } from "../mutations/useCreateProductGroup";
import { useUpdateProductGroup } from "../mutations/useUpdateProductGroup";
import { useDeleteProductGroup } from "../mutations/useDeleteProductGroup";

import type {
  ProductGroup,
  CreateProductGroupRequest,
} from "../types/product-groups.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";

export default function ProductGroupsPage() {
  const [search, setSearch] = useState("");

  const { data, isLoading, isError, isFetching, error, refetch } =
    useProductGroups();

  const createItem = useCreateProductGroup();
  const updateItem = useUpdateProductGroup();
  const deleteItem = useDeleteProductGroup();

  const items = data ?? [];

  const isSubmitting = createItem.isPending || updateItem.isPending;

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) {
      return items;
    }

    return items.filter((item) =>
      [item.name, item.category].some((value) =>
        value.toLowerCase().includes(term),
      ),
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
  } = useMasterCrud<ProductGroup, CreateProductGroupRequest>({
    items,
    create: (values) => createItem.mutateAsync(values),
    update: (id, values) => updateItem.mutateAsync({ id, data: values }),
    remove: (id) => deleteItem.mutateAsync(id),
    isSubmitting,
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Product Groups"
        description="Manage product group master records."
        action={
          <MasterAddButton label="Add Product Group" onClick={handleAdd} />
        }
      />

      <MasterSearch
        value={search}
        onChange={setSearch}
        placeholder="Search product groups..."
      />
      <MasterPageState
        isLoading={isLoading}
        isError={isError && !data}
        error={error}
        loadingMessage="Loading product groups..."
        errorMessage="Failed to load product groups."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <ProductGroupsTable
          productGroups={filteredItems}
          onEdit={handleEdit}
          onDelete={handleDelete}
          isDeleting={deleteItem.isPending}
        />
      </MasterPageState>

      <ProductGroupModal
        open={isModalVisible}
        productGroup={editingItem}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete product group"
        description={`Delete "${itemToDelete?.name ?? ""}"? This cannot be undone. A product group used by products, tray rules or procurement rules cannot be deleted.`}
        isPending={deleteItem.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
