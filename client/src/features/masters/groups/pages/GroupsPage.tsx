import { useState } from "react";

import { GroupsTable } from "../components/GroupsTable";
import { GroupModal } from "../components/GroupModal";
import { DistributorProductPrioritiesSection } from "../components/DistributorProductPrioritiesSection";

import { useGroups } from "../queries/useGroups";
import { useDistributorProductPriorities } from "../queries/useDistributorProductPriorities";
import { useDistributors } from "../../distributors/queries/useDistributors";
import { useProductsActive } from "../../products/queries/useProducts";

import { useCreateGroup } from "../mutations/useCreateGroup";
import { useUpdateGroup } from "../mutations/useUpdateGroup";
import { useDeleteGroup } from "../mutations/useDeleteGroup";

import type { CreateGroupInput, Group } from "../types/groups.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";

export default function GroupsPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<number | null>(null);
  const [groupToDelete, setGroupToDelete] = useState<Group | null>(null);
  const [prioritiesGroupId, setPrioritiesGroupId] = useState<number | null>(
    null,
  );

  const {
    data: groups,
    isLoading,
    isError,
    isFetching,
    error,
    refetch,
  } = useGroups();

  const { data: distributors = [], isLoading: isDistributorsLoading } =
    useDistributors();

  const { data: priorities = [], isLoading: isPrioritiesLoading } =
    useDistributorProductPriorities();

  const { data: products = [], isLoading: isProductsLoading } =
    useProductsActive();

  const createGroup = useCreateGroup();
  const updateGroup = useUpdateGroup();
  const deleteGroup = useDeleteGroup();

  const groupList = groups ?? [];

  const editingGroup =
    groupList.find((group) => group.id === editingGroupId) ?? null;

  // If the group being edited disappears (e.g. deleted elsewhere), close the
  // dialog instead of silently switching it to "Add" mode.
  const isModalVisible =
    isModalOpen && (editingGroupId === null || editingGroup !== null);

  const isSubmitting = createGroup.isPending || updateGroup.isPending;

  const prioritiesGroup =
    groupList.find((group) => group.id === prioritiesGroupId) ?? null;

  const selectedPriorities = priorities.filter(
    (priority) => priority.group_id === prioritiesGroupId,
  );

  const handleAdd = () => {
    setEditingGroupId(null);
    setIsModalOpen(true);
  };

  const handleEdit = (id: number) => {
    setEditingGroupId(id);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingGroupId(null);
  };

  const handleCloseModal = () => {
    if (isSubmitting) {
      return;
    }

    closeModal();
  };

  const handleSubmit = async (data: CreateGroupInput) => {
    try {
      if (editingGroupId === null) {
        await createGroup.mutateAsync(data);
      } else {
        await updateGroup.mutateAsync({ id: editingGroupId, data });
      }
    } catch {
      // The mutation hook already showed the error; keep the modal open so
      // the user's input is not lost.
      return;
    }

    closeModal();
  };

  // Clicking the same group again closes its priorities panel.
  const handlePriorities = (id: number) => {
    setPrioritiesGroupId((current) => (current === id ? null : id));
  };

  const handleDelete = (id: number) => {
    setGroupToDelete(groupList.find((group) => group.id === id) ?? null);
  };

  const handleConfirmDelete = async () => {
    if (!groupToDelete) {
      return;
    }

    try {
      await deleteGroup.mutateAsync(groupToDelete.id);

      if (prioritiesGroupId === groupToDelete.id) {
        setPrioritiesGroupId(null);
      }
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setGroupToDelete(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Groups"
        description="Manage group master data."
        // action={
        //   <Button onClick={handleAdd}>
        //     <Plus className="mr-2 size-4" />
        //     Add Group
        //   </Button>
        // }
        action={<MasterAddButton label="Add Group" onClick={handleAdd} />}
      />

      {/* {isLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading groups...
        </div>
      ) : isError && !groups ? (
        <div className="space-y-3 p-6 text-center">
          <p className="text-destructive">
            {getApiErrorMessage(error, "Failed to load groups.")}
          </p>

          <Button
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            Retry
          </Button>
        </div>
      ) : ( */}
      <MasterPageState
        isLoading={isLoading}
        isError={isError && !groups}
        error={error}
        loadingMessage="Loading groups..."
        errorMessage="Failed to load groups."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <GroupsTable
          groups={groupList}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onPriorities={handlePriorities}
          isDeleting={deleteGroup.isPending}
        />
      </MasterPageState>

      {prioritiesGroup && (
        <DistributorProductPrioritiesSection
          groupId={prioritiesGroup.id}
          groupName={prioritiesGroup.name}
          priorities={selectedPriorities}
          products={products}
          distributors={distributors}
          isLoading={
            isPrioritiesLoading || isProductsLoading || isDistributorsLoading
          }
        />
      )}

      <GroupModal
        open={isModalVisible}
        group={editingGroup}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={groupToDelete !== null}
        title="Delete group"
        description={`Delete "${groupToDelete?.name ?? ""}"? This cannot be undone. A group that has clients, order sheets or product priorities cannot be deleted; mark it inactive instead.`}
        isPending={deleteGroup.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setGroupToDelete(null)}
      />
    </div>
  );
}
