import { useState } from "react";

import { RolesTable } from "../components/RolesTable";
import { RoleModal } from "../components/RoleModal";
import { useRoles } from "../queries/useRoles";
import { useCreateRole } from "../mutations/useCreateRole";
import { useUpdateRole } from "../mutations/useUpdateRole";
import { useDeleteRole } from "../mutations/useDeleteRole";

import type { CreateRoleRequest, Role } from "../types/roles.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "@/features/masters/shared/components";

export default function RolesPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [itemToDelete, setItemToDelete] = useState<Role | null>(null);

  const { data, isLoading, isError, isFetching, error, refetch } = useRoles();

  const createItem = useCreateRole();
  const updateItem = useUpdateRole();
  const deleteItem = useDeleteRole();

  const items = data ?? [];

  const editingItem = items.find((item) => item.id === editingId) ?? null;

  // If the record being edited disappears (e.g. deleted elsewhere), close the
  // dialog instead of silently switching it to "Add" mode.
  const isModalVisible =
    isModalOpen && (editingId === null || editingItem !== null);

  const isSubmitting = createItem.isPending || updateItem.isPending;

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

  const handleSubmit = async (data: CreateRoleRequest) => {
    try {
      if (editingId === null) {
        await createItem.mutateAsync(data);
      } else {
        await updateItem.mutateAsync({ id: editingId, data });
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
        title="Roles"
        description="Manage user roles. System roles (ADMIN, EMPLOYEE) are used by the access rules and cannot be renamed or deleted."
        action={<MasterAddButton label="Add Role" onClick={handleAdd} />}
      />

      <MasterPageState
        isLoading={isLoading}
        isError={isError && !data}
        error={error}
        loadingMessage="Loading roles..."
        errorMessage="Failed to load roles."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <RolesTable
          roles={items}
          onEdit={handleEdit}
          onDelete={handleDelete}
          isDeleting={deleteItem.isPending}
        />
      </MasterPageState>

      <RoleModal
        open={isModalVisible}
        role={editingItem}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete role"
        description={`Delete "${itemToDelete?.name ?? ""}"? This cannot be undone. A role that still has users cannot be deleted.`}
        isPending={deleteItem.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setItemToDelete(null)}
      />
    </div>
  );
}
