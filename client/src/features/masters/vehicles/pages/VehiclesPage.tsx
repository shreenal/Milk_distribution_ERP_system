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
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";

export default function VehiclesPage() {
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

  const isSubmitting = createVehicle.isPending || updateVehicle.isPending;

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
  } = useMasterCrud<Vehicle, CreateVehicleRequest>({
    items: vehicleList,
    create: (data) => createVehicle.mutateAsync(data),
    update: (id, data) => updateVehicle.mutateAsync({ id, data }),
    remove: (id) => deleteVehicle.mutateAsync(id),
    isSubmitting,
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Vehicles"
        description="Manage vehicle master data."
        action={<MasterAddButton label="Add Vehicle" onClick={handleAdd} />}
      />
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
        vehicle={editingItem}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete vehicle"
        description={`Delete "${itemToDelete?.vehicle_number ?? ""}"? This cannot be undone. A vehicle that is assigned to groups or drivers, or already used in allocations or purchases, cannot be deleted; mark it inactive instead.`}
        isPending={deleteVehicle.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
