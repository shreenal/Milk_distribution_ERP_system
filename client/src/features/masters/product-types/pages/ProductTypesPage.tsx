import { useState, useMemo } from "react";
import { ProductTypesTable } from "../components/ProductTypesTable";
import { ProductTypeModal } from "../components/ProductTypeModal";
import { MasterSearch } from "../../shared/components/MasterSearch";
import { useBrandsActive } from "../../brands/queries/useBrands";

import { useProductTypes } from "../queries/useProductTypes";

import { useCreateProductType } from "../mutations/useCreateProductType";
import { useUpdateProductType } from "../mutations/useUpdateProductType";
import { useDeleteProductType } from "../mutations/useDeleteProductType";

import type {
  ProductType,
  CreateProductTypeRequest,
} from "../types/product-types.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";

export default function ProductTypesPage() {
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [itemToDelete, setItemToDelete] = useState<ProductType | null>(null);

  const { data, isLoading, isError, isFetching, error, refetch } =
    useProductTypes();

  const createItem = useCreateProductType();
  const updateItem = useUpdateProductType();
  const deleteItem = useDeleteProductType();

  const {
    data: brands = [],
    isLoading: isBrandsLoading,
    isError: isBrandsError,
  } = useBrandsActive();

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
      [item.name, item.master_brand.name].some((value) =>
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

  const handleSubmit = async (data: CreateProductTypeRequest) => {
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
        title="Product Types"
        description="Manage product type master records."
        // action={
        //   <Button onClick={handleAdd}>
        //     <Plus className="mr-2 size-4" />
        //     Add Product Type
        //   </Button>
        // }
        action={
          <MasterAddButton label="Add Product Type" onClick={handleAdd} />
        }
      />

      <MasterSearch
        value={search}
        onChange={setSearch}
        placeholder="Search product types..."
      />

      {/* {isLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading product types...
        </div>
      ) : isError && !data ? (
        <div className="space-y-3 p-6 text-center">
          <p className="text-destructive">
            {getApiErrorMessage(error, "Failed to load product types.")}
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
        loadingMessage="Loading product types..."
        errorMessage="Failed to load product types."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <ProductTypesTable
          productTypes={filteredItems}
          onEdit={handleEdit}
          onDelete={handleDelete}
          isDeleting={deleteItem.isPending}
        />
      </MasterPageState>

      <ProductTypeModal
        open={isModalVisible}
        productType={editingItem}
        brands={brands}
        isBrandsLoading={isBrandsLoading}
        brandsError={isBrandsError}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete product type"
        description={`Delete "${itemToDelete?.name ?? ""}"? This cannot be undone. A product type used by products or tray rules cannot be deleted.`}
        isPending={deleteItem.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setItemToDelete(null)}
      />
    </div>
  );
}
