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
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";

export default function GroupsPage() {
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

  const isSubmitting = createGroup.isPending || updateGroup.isPending;

  const prioritiesGroup =
    groupList.find((group) => group.id === prioritiesGroupId) ?? null;

  const selectedPriorities = priorities.filter(
    (priority) => priority.group_id === prioritiesGroupId,
  );

  // Clicking the same group again closes its priorities panel.
  const handlePriorities = (id: number) => {
    setPrioritiesGroupId((current) => (current === id ? null : id));
  };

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
  } = useMasterCrud<Group, CreateGroupInput>({
    items: groupList,
    create: (data) => createGroup.mutateAsync(data),
    update: (id, data) => updateGroup.mutateAsync({ id, data }),
    remove: (id) => deleteGroup.mutateAsync(id),
    isSubmitting,
    // The deleted group's priorities panel must close with it.
    onDeleted: (id) =>
      setPrioritiesGroupId((current) => (current === id ? null : current)),
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Groups"
        description="Manage group master data."
        action={<MasterAddButton label="Add Group" onClick={handleAdd} />}
      />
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
        group={editingItem}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete group"
        description={`Delete "${itemToDelete?.name ?? ""}"? This cannot be undone. A group that has clients, order sheets or product priorities cannot be deleted; mark it inactive instead.`}
        isPending={deleteGroup.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
