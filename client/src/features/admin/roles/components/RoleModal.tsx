import { useState, type FormEvent } from "react";

import { Input } from "@/shared/components/ui/input";
import {
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "@/features/masters/shared/components";

import type { CreateRoleRequest, Role } from "../types/roles.types";

interface RoleModalProps {
  open: boolean;
  role: Role | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateRoleRequest) => Promise<void>;
}

export function RoleModal({
  open,
  role,
  isSubmitting = false,
  onClose,
  onSubmit,
}: RoleModalProps) {
  return (
    <MasterFormModal
      open={open}
      title={role ? "Edit Role" : "Add Role"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <RoleForm
        key={role?.id ?? "new"}
        role={role}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type RoleFormProps = Omit<RoleModalProps, "open">;

function RoleForm({
  role,
  isSubmitting = false,
  onClose,
  onSubmit,
}: RoleFormProps) {
  const [name, setName] = useState(role?.name ?? "");

  const isEditing = role !== null;
  const trimmedName = name.trim();
  const canSubmit = trimmedName.length >= 2; // backend: 2..50

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !canSubmit) {
      return;
    }

    await onSubmit({ name: trimmedName });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <MasterField label="Name" htmlFor="role-name" required>
        <Input
          id="role-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          minLength={2}
          maxLength={50}
          required
          disabled={isSubmitting}
          placeholder="Enter role name"
        />
      </MasterField>

      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={canSubmit}
        submitLabel={isEditing ? "Update Role" : "Create Role"}
        onCancel={onClose}
      />
    </form>
  );
}
