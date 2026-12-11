import { useState } from "react";

import { VehiclesTable } from "../components/VehiclesTable";
import { VehicleModal } from "../components/VehicleModal";
import { useVehicles } from "../queries/useVehicles";

import { useCreateVehicle } from "../mutations/useCreateVehicle";
import { useUpdateVehicle } from "../mutations/useUpdateVehicle";
import { useDeleteVehicle } from "../mutations/useDeleteVehicle";

import type { CreateVehicleRequest, Vehicle } from "../types/vehicles.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";

export default function VehiclesPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVehicleId, setEditingVehicleId] = useState<number | null>(null);
  const [vehicleToDelete, setVehicleToDelete] = useState<Vehicle | null>(null);

  const {
    data: vehicles,
    isLoading,
    isError,
    isFetching,
    error,
    refetch,
  } = useVehicles();

  const createVehicle = useCreateVehicle();
  const updateVehicle = useUpdateVehicle();
  const deleteVehicle = useDeleteVehicle();

  const vehicleList = vehicles ?? [];

  const editingVehicle =
    vehicleList.find((vehicle) => vehicle.id === editingVehicleId) ?? null;

  // If the vehicle being edited disappears (e.g. deleted elsewhere), close the
  // dialog instead of silently switching it to "Add" mode.
  const isModalVisible =
    isModalOpen && (editingVehicleId === null || editingVehicle !== null);

  const isSubmitting = createVehicle.isPending || updateVehicle.isPending;

  const handleAdd = () => {
    setEditingVehicleId(null);
    setIsModalOpen(true);
  };

  const handleEdit = (id: number) => {
    setEditingVehicleId(id);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingVehicleId(null);
  };

  const handleCloseModal = () => {
    if (isSubmitting) {
      return;
    }

    closeModal();
  };

  const handleSubmit = async (data: CreateVehicleRequest) => {
    try {
      if (editingVehicleId === null) {
        await createVehicle.mutateAsync(data);
      } else {
        await updateVehicle.mutateAsync({
          id: editingVehicleId,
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
    setVehicleToDelete(
      vehicleList.find((vehicle) => vehicle.id === id) ?? null,
    );
  };

  const handleConfirmDelete = async () => {
    if (!vehicleToDelete) {
      return;
    }

    try {
      await deleteVehicle.mutateAsync(vehicleToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setVehicleToDelete(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Vehicles"
        description="Manage vehicle master data."
        // action={
        //   <Button onClick={handleAdd}>
        //     <Plus className="mr-2 size-4" />
        //     Add Vehicle
        //   </Button>
        // }
        action={<MasterAddButton label="Add Vehicle" onClick={handleAdd} />}
      />

      {/* {isLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading vehicles...
        </div>
      ) : isError && !vehicles ? (
        <div className="space-y-3 p-6 text-center">
          <p className="text-destructive">
            {getApiErrorMessage(error, "Failed to load vehicles.")}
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
        isError={isError && !vehicles}
        error={error}
        loadingMessage="Loading vehicles..."
        errorMessage="Failed to load vehicles."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <VehiclesTable
          vehicles={vehicleList}
          onEdit={handleEdit}
          onDelete={handleDelete}
          isDeleting={deleteVehicle.isPending}
        />
      </MasterPageState>

      <VehicleModal
        open={isModalVisible}
        vehicle={editingVehicle}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={vehicleToDelete !== null}
        title="Delete vehicle"
        description={`Delete "${vehicleToDelete?.vehicle_number ?? ""}"? This cannot be undone. A vehicle that is assigned to groups or drivers, or already used in allocations or purchases, cannot be deleted; mark it inactive instead.`}
        isPending={deleteVehicle.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setVehicleToDelete(null)}
      />
    </div>
  );
}
