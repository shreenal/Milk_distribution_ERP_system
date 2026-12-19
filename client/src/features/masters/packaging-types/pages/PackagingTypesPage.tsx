import { useState, useMemo } from "react";
import { PackagingTypesTable } from "../components/PackagingTypesTable";
import { PackagingTypeModal } from "../components/PackagingTypeModal";
import { MasterSearch } from "../../shared/components/MasterSearch";
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";
import { usePackagingTypes } from "../queries/usePackagingTypes";

import { useCreatePackagingType } from "../mutations/useCreatePackagingType";
import { useUpdatePackagingType } from "../mutations/useUpdatePackagingType";
import { useDeletePackagingType } from "../mutations/useDeletePackagingType";

import type {
  PackagingType,
  CreatePackagingTypeRequest,
} from "../types/packaging-types.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";

export default function PackagingTypesPage() {
  const [search, setSearch] = useState("");

  const { data, isLoading, isError, isFetching, error, refetch } =
    usePackagingTypes();

  const createItem = useCreatePackagingType();
  const updateItem = useUpdatePackagingType();
  const deleteItem = useDeletePackagingType();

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
  } = useMasterCrud<PackagingType, CreatePackagingTypeRequest>({
    items,
    create: (values) => createItem.mutateAsync(values),
    update: (id, values) => updateItem.mutateAsync({ id, data: values }),
    remove: (id) => deleteItem.mutateAsync(id),
    isSubmitting,
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Packaging Types"
        description="Manage packaging type master records."
        action={
          <MasterAddButton label="Add Packaging Type" onClick={handleAdd} />
        }
      />

      <MasterSearch
        value={search}
        onChange={setSearch}
        placeholder="Search packaging types..."
      />

      <MasterPageState
        isLoading={isLoading}
        isError={isError && !data}
        error={error}
        loadingMessage="Loading packaging types..."
        errorMessage="Failed to load packaging types."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <PackagingTypesTable
          packagingTypes={filteredItems}
          onEdit={handleEdit}
          onDelete={handleDelete}
          isDeleting={deleteItem.isPending}
        />
      </MasterPageState>

      <PackagingTypeModal
        open={isModalVisible}
        packagingType={editingItem}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete packaging type"
        description={`Delete "${itemToDelete?.name ?? ""}"? This cannot be undone. A packaging type used by products or tray rules cannot be deleted.`}
        isPending={deleteItem.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
