import { useState, type FormEvent } from "react";
import { Input } from "@/shared/components/ui/input";
import type { CreateDairyRequest, Dairy } from "../types/dairies.types";
import {
  MasterActiveField,
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

interface DairyModalProps {
  open: boolean;
  dairy: Dairy | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateDairyRequest) => Promise<void>;
}

export function DairyModal({
  open,
  dairy,
  isSubmitting = false,
  onClose,
  onSubmit,
}: DairyModalProps) {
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
    //         {dairy ? "Edit Dairy" : "Add Dairy"}
    //       </DialogTitle>
    //     </DialogHeader>

    //     {/* Mounted only while open, so state is initialised once per open and
    //         background refetches cannot overwrite what the user is typing. */}
    //     {open && (
    //       <DairyModalForm
    //         key={dairy?.id ?? "new"}
    //         dairy={dairy}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={dairy ? "Edit Dairy" : "Add Dairy"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <DairyModalForm
        key={dairy?.id ?? "new"}
        dairy={dairy}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type DairyModalFormProps = Omit<DairyModalProps, "open">;

function DairyModalForm({
  dairy,
  isSubmitting = false,
  onClose,
  onSubmit,
}: DairyModalFormProps) {
  const [name, setName] = useState(dairy?.name ?? "");
  const [city, setCity] = useState(dairy?.city ?? "");
  const [isActive, setIsActive] = useState(dairy?.is_active ?? true);

  const isEditing = dairy !== null;
  const trimmedName = name.trim();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !trimmedName) {
      return;
    }

    // An empty city is sent as null so it clears on edit; the backend DTO
    // skips validation for null (IsOptional).
    await onSubmit({
      name: trimmedName,
      city: city.trim() || null,
      is_active: isActive,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* <Field>
        <FieldLabel htmlFor="dairy-name">
          Name <span className="text-destructive">*</span>
        </FieldLabel> */}
      <MasterField label="Name" htmlFor="dairy-name" required>
        <Input
          id="dairy-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          required
          disabled={isSubmitting}
          placeholder="Enter dairy name"
        />
      </MasterField>

      {/* <Field>
        <FieldLabel htmlFor="dairy-city">
          City
        </FieldLabel> */}
      <MasterField label="City" htmlFor="dairy-city">
        <Input
          id="dairy-city"
          value={city}
          onChange={(event) => setCity(event.target.value)}
          maxLength={100}
          disabled={isSubmitting}
          placeholder="Enter city"
        />
      </MasterField>

      {/* <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor="dairy-active">Active</FieldLabel>

          <FieldDescription>
            Inactive dairies are left out of the active list used for selection.
          </FieldDescription>
        </FieldContent>

        <Switch
          id="dairy-active"
          checked={isActive}
          onCheckedChange={setIsActive}
          disabled={isSubmitting}
        />
      </Field> */}
      <MasterActiveField
        id="dairy-active"
        checked={isActive}
        onCheckedChange={setIsActive}
        disabled={isSubmitting}
        description="Inactive dairies are left out of the active list used for selection."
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
              ? "Update Dairy"
              : "Create Dairy"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={!!trimmedName}
        submitLabel={isEditing ? "Update Dairy" : "Create Dairy"}
        onCancel={onClose}
      />
    </form>
  );
}
