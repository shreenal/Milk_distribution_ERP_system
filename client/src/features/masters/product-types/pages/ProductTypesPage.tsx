import { useState, useMemo } from "react";
import { ProductTypesTable } from "../components/ProductTypesTable";
import { ProductTypeModal } from "../components/ProductTypeModal";
import { MasterSearch } from "../../shared/components/MasterSearch";
import { useBrandsActive } from "../../brands/queries/useBrands";

import { useProductTypes } from "../queries/useProductTypes";
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";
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
  } = useMasterCrud<ProductType, CreateProductTypeRequest>({
    items,
    create: (values) => createItem.mutateAsync(values),
    update: (id, values) => updateItem.mutateAsync({ id, data: values }),
    remove: (id) => deleteItem.mutateAsync(id),
    isSubmitting,
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Product Types"
        description="Manage product type master records."
        action={
          <MasterAddButton label="Add Product Type" onClick={handleAdd} />
        }
      />

      <MasterSearch
        value={search}
        onChange={setSearch}
        placeholder="Search product types..."
      />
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
        onCancel={cancelDelete}
      />
    </div>
  );
}
