import { DairiesTable } from "../components/DairiesTable";
import { DairyModal } from "../components/DairyModal";

import { useDairies } from "../queries/useDairies";

import { useCreateDairy } from "../mutations/useCreateDairy";
import { useUpdateDairy } from "../mutations/useUpdateDairy";
import { useDeleteDairy } from "../mutations/useDeleteDairy";

import type { Dairy, CreateDairyRequest } from "../types/dairies.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";

export default function DairiesPage() {
  const { data, isLoading, isError, isFetching, error, refetch } = useDairies();

  const createItem = useCreateDairy();
  const updateItem = useUpdateDairy();
  const deleteItem = useDeleteDairy();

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
  } = useMasterCrud<Dairy, CreateDairyRequest>({
    items,
    create: (values) => createItem.mutateAsync(values),
    update: (id, values) => updateItem.mutateAsync({ id, data: values }),
    remove: (id) => deleteItem.mutateAsync(id),
    isSubmitting,
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Dairies"
        description="Manage dairy master data."
        action={<MasterAddButton label="Add Dairy" onClick={handleAdd} />}
      />

      <MasterPageState
        isLoading={isLoading}
        isError={isError && !data}
        error={error}
        loadingMessage="Loading dairies..."
        errorMessage="Failed to load dairies."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <DairiesTable
          dairies={items}
          onEdit={handleEdit}
          onDelete={handleDelete}
          isDeleting={deleteItem.isPending}
        />
      </MasterPageState>

      <DairyModal
        open={isModalVisible}
        dairy={editingItem}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete dairy"
        description={`Delete "${itemToDelete?.name ?? ""}"? This cannot be undone. A dairy that has brands cannot be deleted; mark it inactive instead.`}
        isPending={deleteItem.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
