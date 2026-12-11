import { useState } from "react";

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

export default function DriversPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDriverId, setEditingDriverId] = useState<number | null>(null);
  const [driverToDelete, setDriverToDelete] = useState<Driver | null>(null);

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

  const editingDriver =
    driverList.find((driver) => driver.id === editingDriverId) ?? null;

  // If the driver being edited disappears (e.g. deleted elsewhere), close the
  // dialog instead of silently switching it to "Add" mode.
  const isModalVisible =
    isModalOpen && (editingDriverId === null || editingDriver !== null);

  const isSubmitting = createDriver.isPending || updateDriver.isPending;

  const handleAdd = () => {
    setEditingDriverId(null);
    setIsModalOpen(true);
  };

  const handleEdit = (id: number) => {
    setEditingDriverId(id);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingDriverId(null);
  };

  const handleCloseModal = () => {
    if (isSubmitting) {
      return;
    }

    closeModal();
  };

  const handleSubmit = async (data: CreateDriverRequest) => {
    try {
      if (editingDriverId === null) {
        await createDriver.mutateAsync(data);
      } else {
        await updateDriver.mutateAsync({
          id: editingDriverId,
          data,
        });
      }
    } catch {
      // The mutation hook already showed the error; keep the modal open so
      // the user's input is not lost.
      return;
    }

    closeModal();
  };

  const handleDelete = (id: number) => {
    setDriverToDelete(driverList.find((driver) => driver.id === id) ?? null);
  };

  const handleConfirmDelete = async () => {
    if (!driverToDelete) {
      return;
    }

    try {
      await deleteDriver.mutateAsync(driverToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setDriverToDelete(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Drivers"
        description="Manage driver master data."
        // action={
        //   <Button onClick={handleAdd}>
        //     <Plus className="mr-2 size-4" />
        //     Add Driver
        //   </Button>
        // }
        action={<MasterAddButton label="Add Driver" onClick={handleAdd} />}
      />

      {/* {isLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading drivers...
        </div>
      ) : isError && !drivers ? (
        <div className="space-y-3 p-6 text-center">
          <p className="text-destructive">
            {getApiErrorMessage(error, "Failed to load drivers.")}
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
        driver={editingDriver}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={driverToDelete !== null}
        title="Delete driver"
        description={`Delete "${driverToDelete?.name ?? ""}"? This cannot be undone.`}
        isPending={deleteDriver.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDriverToDelete(null)}
      />
    </div>
  );
}
