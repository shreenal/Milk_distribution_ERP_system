import { useState, type FormEvent } from "react";
import { Input } from "@/shared/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";

import type {
  CreateGroupInput,
  DeliverySession,
  Group,
} from "../types/groups.types";

import { useActiveVehicles } from "../../vehicles/queries/useVehicles";
import {
  MasterActiveField,
  MasterDataSelector,
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

interface GroupModalProps {
  open: boolean;
  group: Group | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateGroupInput) => Promise<void>;
}

export function GroupModal({
  open,
  group,
  isSubmitting = false,
  onClose,
  onSubmit,
}: GroupModalProps) {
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
    //       <DialogTitle>{group ? "Edit Group" : "Add Group"}</DialogTitle>
    //     </DialogHeader>

    //     {/* Mounted only while open, so state is initialised once per open and
    //         background refetches cannot overwrite what the user is typing. */}
    //     {open && (
    //       <GroupForm
    //         key={group?.id ?? "new"}
    //         group={group}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={group ? "Edit Group" : "Add Group"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <GroupForm
        key={group?.id ?? "new"}
        group={group}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type GroupFormProps = Omit<GroupModalProps, "open">;

function GroupForm({
  group,
  isSubmitting = false,
  onClose,
  onSubmit,
}: GroupFormProps) {
  const [name, setName] = useState(group?.name ?? "");
  const [deliverySession, setDeliverySession] = useState<DeliverySession>(
    group?.delivery_session ?? "NIGHT",
  );
  const [vehicleId, setVehicleId] = useState<number | null>(
    group?.vehicle_id ?? null,
  );
  const [isActive, setIsActive] = useState(group?.is_active ?? true);

  const { data: vehicles = [], isLoading: isVehiclesLoading } =
    useActiveVehicles();

  const isEditing = group !== null;
  const trimmedName = name.trim();

  // Keep the group's current vehicle selectable even if it has since been
  // deactivated; otherwise the select looks blank while the old id is kept.
  const currentVehicle = group?.master_vehicle ?? null;
  const vehicleOptions = [
    ...(currentVehicle !== null &&
    !vehicles.some((vehicle) => vehicle.id === currentVehicle.id)
      ? [
          {
            id: currentVehicle.id,
            label: `${currentVehicle.vehicle_number} (inactive)`,
          },
        ]
      : []),
    ...vehicles.map((vehicle) => ({
      id: vehicle.id,
      label: `${vehicle.vehicle_number}${vehicle.vehicle_name ? ` — ${vehicle.vehicle_name}` : ""}`,
    })),
  ];

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !trimmedName) {
      return;
    }

    await onSubmit({
      name: trimmedName,
      delivery_session: deliverySession,
      vehicle_id: vehicleId,
      is_active: isActive,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* <Field>
        <FieldLabel htmlFor="group-name">
          Group Name <span className="text-destructive">*</span>
        </FieldLabel> */}
      <MasterField label="Group Name" htmlFor="group-name" required>
        <Input
          id="group-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Group 1"
          maxLength={100}
          required
          disabled={isSubmitting}
        />
      </MasterField>

      {/* <Field>
        <FieldLabel htmlFor="group-session">
          Delivery Session
        </FieldLabel> */}
      <MasterField label="Delivery Session" htmlFor="group-session" required>
        <Select
          value={deliverySession}
          onValueChange={(value) => {
            if (value) {
              setDeliverySession(value as DeliverySession);
            }
          }}
          disabled={isSubmitting}
        >
          <SelectTrigger id="group-session" className="w-full">
            <SelectValue />
          </SelectTrigger>

          <SelectContent>
            <SelectItem value="NIGHT">Night</SelectItem>
            <SelectItem value="MORNING">Morning</SelectItem>
          </SelectContent>
        </Select>
      </MasterField>

      {/* <Field>
        <FieldLabel htmlFor="group-vehicle">
          Vehicle
        </FieldLabel> */}
      <MasterDataSelector
        id="group-vehicle"
        label="Vehicle"
        placeholder="No vehicle assigned"
        value={vehicleId ?? undefined}
        onChange={(value) => setVehicleId(value ?? null)}
        options={vehicleOptions}
        isLoading={isVehiclesLoading}
        disabled={isSubmitting}
        noneLabel="No vehicle assigned"
        getOptionLabel={(vehicle) => vehicle.label}
        getOptionValue={(vehicle) => vehicle.id}
      />

      {/* <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor="group-active">
            Active
          </FieldLabel>

          <FieldDescription>
            Inactive groups are left out of the active list used for
            selection.
          </FieldDescription>
        </FieldContent>

        <Switch
          id="group-active"
          checked={isActive}
          onCheckedChange={setIsActive}
          disabled={isSubmitting}
        />
      </Field> */}
      <MasterActiveField
        id="group-active"
        checked={isActive}
        onCheckedChange={setIsActive}
        disabled={isSubmitting}
        description="Inactive groups are left out of the active list used for selection."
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

        <Button type="submit" disabled={isSubmitting || !trimmedName}>
          {isSubmitting
            ? "Saving..."
            : isEditing
              ? "Update Group"
              : "Create Group"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={!!trimmedName}
        submitLabel={isEditing ? "Update Group" : "Create Group"}
        onCancel={onClose}
      />
    </form>
  );
}
