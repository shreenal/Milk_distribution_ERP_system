import { useMemo, useState } from "react";

import { UsersTable } from "../components/UsersTable";
import { UserModal, type UserFormValues } from "../components/UserModal";
import { useUsers } from "../queries/useUsers";
import { useCreateUser } from "../mutations/useCreateUser";
import { useUpdateUser } from "../mutations/useUpdateUser";
import { useDeleteUser } from "../mutations/useDeleteUser";
import { useRoles } from "../../roles/queries/useRoles";

import type { User } from "../types/users.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
  MasterSearch,
} from "@/features/masters/shared/components";

export default function UsersPage() {
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [itemToDelete, setItemToDelete] = useState<User | null>(null);

  const { data, isLoading, isError, isFetching, error, refetch } = useUsers();
  const { data: roles = [], isLoading: isRolesLoading } = useRoles();

  const createItem = useCreateUser();
  const updateItem = useUpdateUser();
  const deleteItem = useDeleteUser();

  const items = data ?? [];

  const editingItem = items.find((item) => item.id === editingId) ?? null;

  // If the record being edited disappears (e.g. deleted elsewhere), close the
  // dialog instead of silently switching it to "Add" mode.
  const isModalVisible =
    isModalOpen && (editingId === null || editingItem !== null);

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

  const handleAdd = () => {
    setEditingId(null);
    setIsModalOpen(true);
  };

  const handleEdit = (id: number) => {
    setEditingId(id);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
  };

  const handleCloseModal = () => {
    if (isSubmitting) {
      return;
    }

    closeModal();
  };

  const handleSubmit = async (values: UserFormValues) => {
    try {
      if (editingId === null) {
        // The form requires a password when creating.
        await createItem.mutateAsync({
          ...values,
          password: values.password as string,
        });
      } else {
        await updateItem.mutateAsync({ id: editingId, data: values });
      }
    } catch {
      // The mutation hook already showed the error; keep the modal open so
      // the user's input is not lost.
      return;
    }

    closeModal();
  };

  const handleDelete = (id: number) => {
    setItemToDelete(items.find((item) => item.id === id) ?? null);
  };

  const handleConfirmDelete = async () => {
    if (!itemToDelete) {
      return;
    }

    try {
      await deleteItem.mutateAsync(itemToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setItemToDelete(null);
    }
  };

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
        onCancel={() => setItemToDelete(null)}
      />
    </div>
  );
}
