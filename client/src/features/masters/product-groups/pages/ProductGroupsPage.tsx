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

export default function ProductGroupsPage() {
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [itemToDelete, setItemToDelete] = useState<ProductGroup | null>(null);

  const { data, isLoading, isError, isFetching, error, refetch } =
    useProductGroups();

  const createItem = useCreateProductGroup();
  const updateItem = useUpdateProductGroup();
  const deleteItem = useDeleteProductGroup();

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

    return items.filter((item) =>
      [item.name, item.category].some((value) =>
        value.toLowerCase().includes(term),
      ),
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

  const handleSubmit = async (data: CreateProductGroupRequest) => {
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
        title="Product Groups"
        description="Manage product group master records."
        // action={
        //   <Button onClick={handleAdd}>
        //     <Plus className="mr-2 size-4" />
        //     Add Product Group
        //   </Button>
        // }
        action={
          <MasterAddButton label="Add Product Group" onClick={handleAdd} />
        }
      />

      <MasterSearch
        value={search}
        onChange={setSearch}
        placeholder="Search product groups..."
      />

      {/* {isLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading product groups...
        </div>
      ) : isError && !data ? (
        <div className="space-y-3 p-6 text-center">
          <p className="text-destructive">
            {getApiErrorMessage(error, "Failed to load product groups.")}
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
        onCancel={() => setItemToDelete(null)}
      />
    </div>
  );
}
