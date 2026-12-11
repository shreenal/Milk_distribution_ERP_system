import { useState, type FormEvent } from "react";
import { Input } from "@/shared/components/ui/input";
import type {
  PackagingType,
  CreatePackagingTypeRequest,
} from "../types/packaging-types.types";
import {
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

interface PackagingTypeModalProps {
  open: boolean;
  packagingType: PackagingType | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreatePackagingTypeRequest) => Promise<void>;
}

export function PackagingTypeModal({
  open,
  packagingType,
  isSubmitting = false,
  onClose,
  onSubmit,
}: PackagingTypeModalProps) {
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
    //         {packagingType ? "Edit Packaging Type" : "Add Packaging Type"}
    //       </DialogTitle>
    //     </DialogHeader>

    //     {/* Mounted only while open, so state is initialised once per open and
    //         background refetches cannot overwrite what the user is typing. */}
    //     {open && (
    //       <PackagingTypeModalForm
    //         key={packagingType?.id ?? "new"}
    //         packagingType={packagingType}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={packagingType ? "Edit Packaging Type" : "Add Packaging Type"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <PackagingTypeModalForm
        key={packagingType?.id ?? "new"}
        packagingType={packagingType}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type PackagingTypeModalFormProps = Omit<PackagingTypeModalProps, "open">;

function PackagingTypeModalForm({
  packagingType,
  isSubmitting = false,
  onClose,
  onSubmit,
}: PackagingTypeModalFormProps) {
  const [name, setName] = useState(packagingType?.name ?? "");

  const isEditing = packagingType !== null;
  const trimmedName = name.trim();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !trimmedName) {
      return;
    }

    await onSubmit({ name: trimmedName });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* <div className="space-y-2">
        <Label htmlFor="packaging-type-name">
          Name <span className="text-destructive">*</span>
        </Label> */}
      <MasterField label="Name" htmlFor="packaging-type-name" required>
        <Input
          id="packaging-type-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          required
          disabled={isSubmitting}
          placeholder="Enter packaging type name"
        />
      </MasterField>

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
              ? "Update Packaging Type"
              : "Create Packaging Type"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={!!trimmedName}
        submitLabel={
          isEditing ? "Update Packaging Type" : "Create Packaging Type"
        }
        onCancel={onClose}
      />
    </form>
  );
}
