import { useState, type FormEvent } from "react";
import { Input } from "@/shared/components/ui/input";
import {
  MasterActiveField,
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

import type { Bank, CreateBankRequest } from "../types/banks.types";

interface BankModalProps {
  open: boolean;
  bank: Bank | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateBankRequest) => Promise<void>;
}

export function BankModal({
  open,
  bank,
  isSubmitting = false,
  onClose,
  onSubmit,
}: BankModalProps) {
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
    //         {bank ? "Edit Bank" : "Add Bank"}
    //       </DialogTitle>
    //     </DialogHeader>

    //     {/*
    //       The form owns its state and is mounted only while the dialog is
    //       open, so values are initialised once per open. Background refetches
    //       of the list can no longer overwrite what the user is typing.
    //     */}
    //     {open && (
    //       <BankForm
    //         key={bank?.id ?? "new"}
    //         bank={bank}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={bank ? "Edit Bank" : "Add Bank"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <BankForm
        key={bank?.id ?? "new"}
        bank={bank}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type BankFormProps = Omit<BankModalProps, "open">;

function BankForm({
  bank,
  isSubmitting = false,
  onClose,
  onSubmit,
}: BankFormProps) {
  const [name, setName] = useState(bank?.name ?? "");
  const [isActive, setIsActive] = useState(bank?.is_active ?? true);

  const isEditing = bank !== null;
  const trimmedName = name.trim();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !trimmedName) {
      return;
    }

    await onSubmit({
      name: trimmedName,
      is_active: isActive,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* <Field>
        <FieldLabel htmlFor="bank-name">
          Name <span className="text-destructive">*</span>
        </FieldLabel> */}
      <MasterField label="Name" htmlFor="bank-name" required>
        <Input
          id="bank-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          required
          disabled={isSubmitting}
          placeholder="Enter bank name"
        />

        {/* <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor="bank-active">
            Active
          </FieldLabel>

          <FieldDescription>
            Inactive banks are left out of the active list used for selection.
          </FieldDescription>
        </FieldContent>

        <Switch
          id="bank-active"
          checked={isActive}
          onCheckedChange={setIsActive}
          disabled={isSubmitting}
        />
      </Field> */}
        <MasterActiveField
          id="bank-active"
          checked={isActive}
          onCheckedChange={setIsActive}
          disabled={isSubmitting}
          description="Inactive banks are left out of the active list used for selection."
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

        <Button
          type="submit"
          disabled={isSubmitting || !trimmedName}
        >
          {isSubmitting
            ? "Saving..."
            : isEditing
              ? "Update Bank"
              : "Create Bank"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={!!trimmedName}
        submitLabel={isEditing ? "Update Bank" : "Create Bank"}
        onCancel={onClose}
      />
    </form>
  );
}
