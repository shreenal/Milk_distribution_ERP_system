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
        <MasterActiveField
          id="bank-active"
          checked={isActive}
          onCheckedChange={setIsActive}
          disabled={isSubmitting}
          description="Inactive banks are left out of the active list used for selection."
        />
      </MasterField>
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={!!trimmedName}
        submitLabel={isEditing ? "Update Bank" : "Create Bank"}
        onCancel={onClose}
      />
    </form>
  );
}
