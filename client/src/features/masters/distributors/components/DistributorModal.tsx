import { useState, type FormEvent } from "react";
import { Input } from "@/shared/components/ui/input";
import type {
  CreateDistributorRequest,
  Distributor,
} from "../types/distributors.types";
import {
  MasterActiveField,
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

interface DistributorModalProps {
  open: boolean;
  distributor: Distributor | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateDistributorRequest) => Promise<void>;
}

export function DistributorModal({
  open,
  distributor,
  isSubmitting = false,
  onClose,
  onSubmit,
}: DistributorModalProps) {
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
    //         {distributor ? "Edit Distributor" : "Add Distributor"}
    //       </DialogTitle>
    //     </DialogHeader>

    //     {/* Mounted only while open, so state is initialised once per open and
    //         background refetches cannot overwrite what the user is typing. */}
    //     {open && (
    //       <DistributorForm
    //         key={distributor?.id ?? "new"}
    //         distributor={distributor}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={distributor ? "Edit Distributor" : "Add Distributor"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <DistributorForm
        key={distributor?.id ?? "new"}
        distributor={distributor}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type DistributorFormProps = Omit<DistributorModalProps, "open">;

function DistributorForm({
  distributor,
  isSubmitting = false,
  onClose,
  onSubmit,
}: DistributorFormProps) {
  const [name, setName] = useState(distributor?.name ?? "");
  const [contact, setContact] = useState(distributor?.contact ?? "");
  const [email, setEmail] = useState(distributor?.email ?? "");
  const [isActive, setIsActive] = useState(distributor?.is_active ?? true);

  const isEditing = distributor !== null;
  const trimmedName = name.trim();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !trimmedName) {
      return;
    }

    // Empty optional fields are sent as null so they clear on edit; the
    // backend DTOs skip validation for null (IsOptional).
    await onSubmit({
      name: trimmedName,
      contact: contact.trim() || null,
      email: email.trim() || null,
      is_active: isActive,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* <Field>
        <FieldLabel htmlFor="distributor-name">
          Name <span className="text-destructive">*</span>
        </FieldLabel> */}
      <MasterField label="Name" htmlFor="distributor-name" required>
        <Input
          id="distributor-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          required
          disabled={isSubmitting}
          placeholder="Distributor name"
        />
      </MasterField>

      <MasterField label="Contact" htmlFor="distributor-contact">
        <Input
          id="distributor-contact"
          value={contact}
          onChange={(event) => setContact(event.target.value)}
          maxLength={20}
          disabled={isSubmitting}
          placeholder="Contact number"
        />
      </MasterField>

      <MasterField label="Email" htmlFor="distributor-email">
        <Input
          id="distributor-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          maxLength={100}
          disabled={isSubmitting}
          placeholder="Email address"
        />
      </MasterField>

      <MasterActiveField
        id="distributor-active"
        checked={isActive}
        onCheckedChange={setIsActive}
        disabled={isSubmitting}
        description="Inactive distributors are left out of the active list used for selection."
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
              ? "Update Distributor"
              : "Create Distributor"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={!!trimmedName}
        submitLabel={isEditing ? "Update Distributor" : "Create Distributor"}
        onCancel={onClose}
      />
    </form>
  );
}
