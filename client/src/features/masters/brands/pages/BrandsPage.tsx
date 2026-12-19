import { BrandsTable } from "../components/BrandsTable";
import { BrandModal } from "../components/BrandModal";
import { useBrands } from "../queries/useBrands";
import { useCreateBrand } from "../mutations/useCreateBrand";
import { useUpdateBrand } from "../mutations/useUpdateBrand";
import { useDeleteBrand } from "../mutations/useDeleteBrand";

import type { Brand, CreateBrandInput } from "../types/brands.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";

export default function BrandsPage() {
  const { data, isLoading, isError, isFetching, error, refetch } = useBrands();

  const createItem = useCreateBrand();
  const updateItem = useUpdateBrand();
  const deleteItem = useDeleteBrand();

  const items = data ?? [];

  const isSubmitting = createItem.isPending || updateItem.isPending;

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
  } = useMasterCrud<Brand, CreateBrandInput>({
    items,
    create: (values) => createItem.mutateAsync(values),
    update: (id, values) => updateItem.mutateAsync({ id, data: values }),
    remove: (id) => deleteItem.mutateAsync(id),
    isSubmitting,
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Brands"
        description="Manage brand master data."
        action={<MasterAddButton label="Add Brand" onClick={handleAdd} />}
      />
      <MasterPageState
        isLoading={isLoading}
        isError={isError && !data}
        error={error}
        loadingMessage="Loading brands..."
        errorMessage="Failed to load brands."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <BrandsTable
          brands={items}
          onEdit={handleEdit}
          onDelete={handleDelete}
          isDeleting={deleteItem.isPending}
        />
      </MasterPageState>

      <BrandModal
        open={isModalVisible}
        brand={editingItem}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete brand"
        description={`Delete "${itemToDelete?.name ?? ""}"? This cannot be undone. A brand used by products, tray types or rules cannot be deleted; mark it inactive instead.`}
        isPending={deleteItem.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
