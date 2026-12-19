import { useState, type FormEvent } from "react";

import { Input } from "@/shared/components/ui/input";
import {
  MasterActiveField,
  MasterDataSelector,
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "@/features/masters/shared/components";

import type { Role } from "../../roles/types/roles.types";
import type { User } from "../types/users.types";

export interface UserFormValues {
  role_id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  is_active: boolean;
  /** Absent when left blank on edit (keeps the current password). */
  password?: string;
}

interface UserModalProps {
  open: boolean;
  user: User | null;
  currentUserId: number; // <-- Add this (or get from your useAuth hook)
  roles: Pick<Role, "id" | "name">[];
  isRolesLoading?: boolean;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: UserFormValues) => Promise<void>;
}

export function UserModal({
  open,
  user,
  currentUserId,
  roles,
  isRolesLoading = false,
  isSubmitting = false,
  onClose,
  onSubmit,
}: UserModalProps) {
  return (
    <MasterFormModal
      open={open}
      title={user ? "Edit User" : "Add User"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <UserForm
        key={user?.id ?? "new"}
        user={user}
        currentUserId={currentUserId} // <-- 2. Pass it down here
        roles={roles}
        isRolesLoading={isRolesLoading}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type UserFormProps = Omit<UserModalProps, "open">;

// Backend: 8..72 characters AND at most 72 bytes (bcrypt ignores the rest).
const PASSWORD_MIN = 8;
const PASSWORD_MAX_BYTES = 72;
const isPasswordValid = (value: string) =>
  value.length >= PASSWORD_MIN &&
  new TextEncoder().encode(value).length <= PASSWORD_MAX_BYTES;

function UserForm({
  user,
  roles,
  currentUserId,
  isRolesLoading = false,
  isSubmitting = false,
  onClose,
  onSubmit,
}: UserFormProps) {
  const [firstName, setFirstName] = useState(user?.first_name ?? "");
  const [lastName, setLastName] = useState(user?.last_name ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState<number | null>(user?.role_id ?? null);
  const [isActive, setIsActive] = useState(user?.is_active ?? true);

  const isEditing = user !== null;
  const isOtherAdmin =
    isEditing && user.role?.name === "ADMIN" && user.id !== currentUserId;
  const trimmedFirst = firstName.trim();
  const trimmedLast = lastName.trim();
  const trimmedUsername = username.trim();
  const trimmedEmail = email.trim();

  const passwordOk =
    isEditing || isOtherAdmin
      ? password === "" || isPasswordValid(password)
      : isPasswordValid(password);


  const canSubmit =
    roleId !== null &&
    trimmedUsername.length >= 3 &&
    trimmedFirst.length >= 2 &&
    trimmedLast.length >= 2 &&
    trimmedEmail !== "" &&
    passwordOk;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !canSubmit || roleId === null) {
      return;
    }

    await onSubmit({
      role_id: roleId,
      username: trimmedUsername,
      email: trimmedEmail,
      first_name: trimmedFirst,
      last_name: trimmedLast,
      is_active: isActive,
      ...(password !== "" && { password }),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-2 gap-4">
        <MasterField label="First Name" htmlFor="user-first-name" required>
          <Input
            id="user-first-name"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            minLength={2}
            maxLength={50}
            required
            disabled={isSubmitting}
          />
        </MasterField>

        <MasterField label="Last Name" htmlFor="user-last-name" required>
          <Input
            id="user-last-name"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            minLength={2}
            maxLength={50}
            required
            disabled={isSubmitting}
          />
        </MasterField>
      </div>

      <MasterField label="Username" htmlFor="user-username" required>
        <Input
          id="user-username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          minLength={3}
          maxLength={50}
          autoComplete="off"
          required
          disabled={isSubmitting}
        />
      </MasterField>

      <MasterField label="Email" htmlFor="user-email" required>
        <Input
          id="user-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          maxLength={100}
          required
          disabled={isSubmitting}
        />
      </MasterField>

      {!isOtherAdmin && (
        <MasterField
          label="Password"
          htmlFor="user-password"
          required={!isEditing}
          description={
            isEditing
              ? "Leave blank to keep the current password. Changing it signs the user out of all sessions."
              : "8 to 72 characters (at most 72 bytes)."
          }
          error={
            password !== "" && !isPasswordValid(password)
              ? "Password must be 8 to 72 characters and at most 72 bytes."
              : undefined
          }
        >
          <Input
            id="user-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            disabled={isSubmitting}
          />
        </MasterField>
      )}
      <MasterDataSelector
        id="user-role"
        label="Role"
        placeholder="Select role"
        value={roleId ?? undefined}
        onChange={(value) => setRoleId(value ?? null)}
        options={roles}
        isLoading={isRolesLoading}
        disabled={isSubmitting}
        required
        getOptionLabel={(role) => role.name}
        getOptionValue={(role) => role.id}
      />

      <MasterActiveField
        id="user-active"
        checked={isActive}
        onCheckedChange={setIsActive}
        disabled={isSubmitting}
        description="Inactive users cannot sign in. The last active administrator cannot be deactivated."
      />

      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={canSubmit}
        submitLabel={isEditing ? "Update User" : "Create User"}
        onCancel={onClose}
      />
    </form>
  );
}
