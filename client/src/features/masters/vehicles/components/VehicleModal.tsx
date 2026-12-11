import { useState, type FormEvent } from "react";
import { Input } from "@/shared/components/ui/input";

import type { CreateVehicleRequest, Vehicle } from "../types/vehicles.types";
import {
  MasterActiveField,
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

interface VehicleModalProps {
  open: boolean;
  vehicle: Vehicle | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateVehicleRequest) => Promise<void>;
}

export function VehicleModal({
  open,
  vehicle,
  isSubmitting = false,
  onClose,
  onSubmit,
}: VehicleModalProps) {
  return (
    // <Dialog
    //   open={open}
    //   onOpenChange={(value) => {
    //     if (!value && !isSubmitting) {
    //       onClose();
    //     }
    //   }}
    // >
    //   <DialogContent>
    //     <DialogHeader>
    //       <DialogTitle>
    //         {vehicle ? "Edit Vehicle" : "Add Vehicle"}
    //       </DialogTitle>
    //     </DialogHeader>

    //     {/*
    //       The form owns its state and is mounted only while the dialog is
    //       open, so values are initialised once per open. Background refetches
    //       of the list can no longer overwrite what the user is typing.
    //     */}
    //     {open && (
    //       <VehicleForm
    //         key={vehicle?.id ?? "new"}
    //         vehicle={vehicle}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={vehicle ? "Edit Vehicle" : "Add Vehicle"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <VehicleForm
        key={vehicle?.id ?? "new"}
        vehicle={vehicle}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type VehicleFormProps = Omit<VehicleModalProps, "open">;

function VehicleForm({
  vehicle,
  isSubmitting = false,
  onClose,
  onSubmit,
}: VehicleFormProps) {
  const [vehicleNumber, setVehicleNumber] = useState(
    vehicle?.vehicle_number ?? "",
  );
  const [vehicleName, setVehicleName] = useState(vehicle?.vehicle_name ?? "");
  const [capacity, setCapacity] = useState(
    vehicle?.capacity != null ? String(vehicle.capacity) : "",
  );
  const [isActive, setIsActive] = useState(vehicle?.is_active ?? true);

  const isEditing = vehicle !== null;
  const trimmedNumber = vehicleNumber.trim();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !trimmedNumber) {
      return;
    }

    // null (not undefined) so clearing a field actually reaches the backend.
    // A blank check, not truthiness, so a capacity of 0 is kept.
    await onSubmit({
      vehicle_number: trimmedNumber,
      vehicle_name: vehicleName.trim() || null,
      capacity: capacity.trim() === "" ? null : Number(capacity),
      is_active: isActive,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* <Field>
        <FieldLabel htmlFor="vehicle-number">
          Vehicle Number{" "}
          <span className="text-destructive">*</span>
        </FieldLabel> */}
      <MasterField label="Vehicle Number" htmlFor="vehicle-number" required>
        <Input
          id="vehicle-number"
          value={vehicleNumber}
          onChange={(event) => setVehicleNumber(event.target.value)}
          maxLength={20}
          required
          disabled={isSubmitting}
          placeholder="Enter vehicle number"
        />
      </MasterField>

      {/* <Field>
        <FieldLabel htmlFor="vehicle-name">
          Vehicle Name
        </FieldLabel> */}
      <MasterField label="Name" htmlFor="vehicle-name">
        <Input
          id="vehicle-name"
          value={vehicleName}
          onChange={(event) => setVehicleName(event.target.value)}
          maxLength={100}
          disabled={isSubmitting}
          placeholder="Enter vehicle name"
        />
      </MasterField>

      {/* <Field>
        <FieldLabel htmlFor="vehicle-capacity">
          Capacity
        </FieldLabel> */}
      <MasterField label="Capacity" htmlFor="vehicle-capacity">
        <Input
          id="vehicle-capacity"
          type="number"
          min={0}
          max={2147483647}
          step={1}
          value={capacity}
          onChange={(event) => setCapacity(event.target.value)}
          disabled={isSubmitting}
          placeholder="Enter capacity"
        />
      </MasterField>

      {/* <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor="vehicle-active">
            Active
          </FieldLabel>

          <FieldDescription>
            Inactive vehicles are left out of the active
            list used for selection.
          </FieldDescription>
        </FieldContent>

        <Switch
          id="vehicle-active"
          checked={isActive}
          onCheckedChange={setIsActive}
          disabled={isSubmitting}
        />
      </Field> */}
      <MasterActiveField
        id="vehicle-active"
        checked={isActive}
        onCheckedChange={setIsActive}
        disabled={isSubmitting}
        description="Inactive vehicle are left out of the active list used for selection."
      />
      {/* <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={isSubmitting}
        >
          Cancel
        </Button>

        <Button
          type="submit"
          disabled={isSubmitting || !trimmedNumber}
        >
          {isSubmitting
            ? "Saving..."
            : isEditing
              ? "Update Vehicle"
              : "Create Vehicle"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={!!trimmedNumber}
        submitLabel={isEditing ? "Update Vehicle" : "Create Vehicle"}
        onCancel={onClose}
      />
    </form>
  );
}
