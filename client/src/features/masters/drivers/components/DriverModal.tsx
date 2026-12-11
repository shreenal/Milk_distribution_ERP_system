import { useState, type FormEvent } from "react";
import { Input } from "@/shared/components/ui/input";
import { useActiveVehicles } from "../../vehicles/queries/useVehicles";
import type { Vehicle } from "../../vehicles/types/vehicles.types";

import type { CreateDriverRequest, Driver } from "../types/drivers.types";
import {
  MasterActiveField,
  MasterDataSelector,
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

interface DriverModalProps {
  open: boolean;
  driver: Driver | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateDriverRequest) => Promise<void>;
}

function vehicleLabel(vehicle: Vehicle) {
  return `${vehicle.vehicle_number}${
    vehicle.vehicle_name ? ` — ${vehicle.vehicle_name}` : ""
  }${vehicle.is_active ? "" : " (inactive)"}`;
}

export function DriverModal({
  open,
  driver,
  isSubmitting = false,
  onClose,
  onSubmit,
}: DriverModalProps) {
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
    //         {driver ? "Edit Driver" : "Add Driver"}
    //       </DialogTitle>
    //     </DialogHeader>

    //     {/*
    //       The form owns its state and is mounted only while the dialog is
    //       open, so values are initialised once per open. Background refetches
    //       of the list can no longer overwrite what the user is typing.
    //     */}
    //     {open && (
    //       <DriverForm
    //         key={driver?.id ?? "new"}
    //         driver={driver}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={driver ? "Edit Driver" : "Add Driver"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <DriverForm
        key={driver?.id ?? "new"}
        driver={driver}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type DriverFormProps = Omit<DriverModalProps, "open">;

function DriverForm({
  driver,
  isSubmitting = false,
  onClose,
  onSubmit,
}: DriverFormProps) {
  const [name, setName] = useState(driver?.name ?? "");
  const [contact, setContact] = useState(driver?.contact ?? "");
  const [vehicleId, setVehicleId] = useState<number | null>(
    driver?.vehicle_id ?? null,
  );
  const [isActive, setIsActive] = useState(driver?.is_active ?? true);

  const { data: activeVehicles = [], isLoading: isVehiclesLoading } =
    useActiveVehicles();

  const isEditing = driver !== null;
  const trimmedName = name.trim();

  // The driver's current vehicle may be inactive and so missing from the
  // active list; keep it in the options so it still shows and is kept on save.
  const currentVehicle = driver?.master_vehicle ?? null;

  const vehicleOptions =
    currentVehicle &&
    !activeVehicles.some((vehicle) => vehicle.id === currentVehicle.id)
      ? [currentVehicle, ...activeVehicles]
      : activeVehicles;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !trimmedName) {
      return;
    }

    // null (not undefined) so clearing a field actually reaches the backend.
    await onSubmit({
      name: trimmedName,
      contact: contact.trim() || null,
      vehicle_id: vehicleId,
      is_active: isActive,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* <Field>
        <FieldLabel htmlFor="driver-name">
          Name{" "}
          <span className="text-destructive">*</span>
        </FieldLabel> */}
      <MasterField label="Name" htmlFor="driver-name" required>
        <Input
          id="driver-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          required
          disabled={isSubmitting}
          placeholder="Enter driver name"
        />
      </MasterField>

      {/* <Field>
        <FieldLabel htmlFor="driver-contact">
          Contact
        </FieldLabel> */}
      <MasterField label="Contact" htmlFor="driver-contact">
        <Input
          id="driver-contact"
          value={contact}
          onChange={(event) => setContact(event.target.value)}
          maxLength={20}
          disabled={isSubmitting}
          placeholder="Enter contact number"
        />
      </MasterField>

      {/* <Field>
        <FieldLabel htmlFor="driver-vehicle">
          Vehicle
        </FieldLabel> */}
      {/* <Select
          value={vehicleId?.toString() ?? "none"}
          onValueChange={(value) =>
            setVehicleId(
              !value || value === "none"
                ? null
                : Number(value),
            )
          }
          disabled={
            isSubmitting || isVehiclesLoading
          }
        >
          <SelectTrigger
            id="driver-vehicle"
            className="w-full"
          >
            <SelectValue
              placeholder={
                isVehiclesLoading
                  ? "Loading vehicles..."
                  : "Select vehicle"
              }
            />
          </SelectTrigger>

          <SelectContent>
            <SelectItem value="none">
              No vehicle
            </SelectItem>

            {vehicleOptions.map((vehicle) => (
              <SelectItem
                key={vehicle.id}
                value={vehicle.id.toString()}
              >
                {vehicleLabel(vehicle)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select> */}
      <MasterDataSelector
        id="driver-vehicle"
        label="Vehicle"
        placeholder="Select vehicle"
        value={vehicleId ?? undefined}
        onChange={(value) => setVehicleId(value ?? null)}
        options={vehicleOptions}
        isLoading={isVehiclesLoading}
        disabled={isSubmitting}
        noneLabel="No vehicle"
        getOptionLabel={vehicleLabel}
        getOptionValue={(vehicle) => vehicle.id}
      />

      {/* <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor="driver-active">
            Active
          </FieldLabel>

          <FieldDescription>
            Inactive drivers are left out of the active
            list used for selection.
          </FieldDescription>
        </FieldContent>

        <Switch
          id="driver-active"
          checked={isActive}
          onCheckedChange={setIsActive}
          disabled={isSubmitting}
        />
      </Field> */}
      <MasterActiveField
        id="driver-active"
        checked={isActive}
        onCheckedChange={setIsActive}
        disabled={isSubmitting}
        description="Inactive drivers are left out of the active list used for selection."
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
          disabled={
            isSubmitting || !trimmedName
          }
        >
          {isSubmitting
            ? "Saving..."
            : isEditing
              ? "Update Driver"
              : "Create Driver"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={!!trimmedName}
        submitLabel={isEditing ? "Update Driver" : "Create Driver"}
        onCancel={onClose}
      />
    </form>
  );
}
