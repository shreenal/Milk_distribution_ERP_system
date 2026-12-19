import { DriversTable } from "../components/DriversTable";
import { DriverModal } from "../components/DriverModal";
import { useDrivers } from "../queries/useDrivers";
import { useCreateDriver } from "../mutations/useCreateDriver";
import { useUpdateDriver } from "../mutations/useUpdateDriver";
import { useDeleteDriver } from "../mutations/useDeleteDriver";

import type { CreateDriverRequest, Driver } from "../types/drivers.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";

export default function DriversPage() {
  const {
    data: drivers,
    isLoading,
    isError,
    isFetching,
    error,
    refetch,
  } = useDrivers();

  const createDriver = useCreateDriver();
  const updateDriver = useUpdateDriver();
  const deleteDriver = useDeleteDriver();

  const driverList = drivers ?? [];

  const isSubmitting = createDriver.isPending || updateDriver.isPending;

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
  } = useMasterCrud<Driver, CreateDriverRequest>({
    items: driverList,
    create: (data) => createDriver.mutateAsync(data),
    update: (id, data) => updateDriver.mutateAsync({ id, data }),
    remove: (id) => deleteDriver.mutateAsync(id),
    isSubmitting,
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Drivers"
        description="Manage driver master data."
        action={<MasterAddButton label="Add Driver" onClick={handleAdd} />}
      />

      <MasterPageState
        isLoading={isLoading}
        isError={isError && !drivers}
        error={error}
        loadingMessage="Loading drivers..."
        errorMessage="Failed to load drivers."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <DriversTable
          drivers={driverList}
          onEdit={handleEdit}
          onDelete={handleDelete}
          isDeleting={deleteDriver.isPending}
        />
      </MasterPageState>

      <DriverModal
        open={isModalVisible}
        driver={editingItem}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete driver"
        description={`Delete "${itemToDelete?.name ?? ""}"? This cannot be undone.`}
        isPending={deleteDriver.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
