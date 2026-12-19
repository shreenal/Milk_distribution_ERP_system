import { useMemo, useState } from "react";

import { UsersTable } from "../components/UsersTable";
import { UserModal, type UserFormValues } from "../components/UserModal";
import { useUsers } from "../queries/useUsers";
import { useCreateUser } from "../mutations/useCreateUser";
import { useUpdateUser } from "../mutations/useUpdateUser";
import { useDeleteUser } from "../mutations/useDeleteUser";
import { useRoles } from "../../roles/queries/useRoles";
import { useAuthStore } from "@/features/auth/store/authStore";
import type { User } from "../types/users.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
  MasterSearch,
} from "@/features/masters/shared/components";
import { useMasterCrud } from "@/features/masters/shared/hooks/useMasterCrud";

export default function UsersPage() {
  const [search, setSearch] = useState("");

  const { data, isLoading, isError, isFetching, error, refetch } = useUsers();
  const { data: roles = [], isLoading: isRolesLoading } = useRoles();
  const currentUser = useAuthStore((state) => state.user);
  const createItem = useCreateUser();
  const updateItem = useUpdateUser();
  const deleteItem = useDeleteUser();

  const items = data ?? [];

  const isSubmitting = createItem.isPending || updateItem.isPending;

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) {
      return items;
    }

    return items.filter((item) =>
      [
        item.username,
        item.first_name,
        item.last_name,
        item.email,
        item.role.name,
      ].some((value) => value.toLowerCase().includes(term)),
    );
  }, [items, search]);

  const {
    editingItem,
    isModalVisible,
    itemToDelete,
    handleAdd,
    handleEdit,
    handleSubmit,
    handleCloseModal,
    handleDelete,
    handleConfirmDelete,
    cancelDelete,
  } = useMasterCrud<User, UserFormValues>({
    items,
    create: (values) =>
      // The form requires a password when creating.
      createItem.mutateAsync({
        ...values,
        password: values.password as string,
      }),
    update: (id, values) => updateItem.mutateAsync({ id, data: values }),
    remove: (id) => deleteItem.mutateAsync(id),
    isSubmitting,
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Users"
        description="Manage user accounts and their roles."
        action={<MasterAddButton label="Add User" onClick={handleAdd} />}
      />

      <MasterSearch
        value={search}
        onChange={setSearch}
        placeholder="Search users..."
      />

      <MasterPageState
        isLoading={isLoading}
        isError={isError && !data}
        error={error}
        loadingMessage="Loading users..."
        errorMessage="Failed to load users."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <UsersTable
          users={filteredItems}
          onEdit={handleEdit}
          onDelete={handleDelete}
          isDeleting={deleteItem.isPending}
        />
      </MasterPageState>

      <UserModal
        open={isModalVisible}
        user={editingItem}
        currentUserId={currentUser?.id ?? 0}
        roles={roles}
        isRolesLoading={isRolesLoading}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete user"
        description={`Delete "${itemToDelete?.username ?? ""}"? This cannot be undone. A user who appears in the audit log, a purchase sign-off or a void record cannot be deleted; deactivate them instead.`}
        isPending={deleteItem.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
