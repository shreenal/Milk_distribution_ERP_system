import { Fragment, useState } from "react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";

import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterDataSelector,
  MasterField,
  MasterFormFooter,
  MasterInlineForm,
  MasterSection,
  MasterStatusBadge,
  MasterTable,
  MasterTableActions,
  MasterTableCell,
  MasterTableRow,
} from "../../shared/components";

import { useGroupsActive } from "../../groups/queries/useGroups";
import { useDistributorsActive } from "../../distributors/queries/useDistributors";

import { useCreateDistributorProductPriority } from "../mutations/useCreateDistributorProductPriority";
import { useUpdateDistributorProductPriority } from "../mutations/useUpdateDistributorProductPriority";
import { useDeleteDistributorProductPriority } from "../mutations/useDeleteDistributorProductPriority";

import type {
  DistributorProductPriority,
  ProductConfiguration,
} from "../types/products.types";

interface DistributorProductPrioritiesSectionProps {
  product: ProductConfiguration;
  priorities: DistributorProductPriority[];
}

export function DistributorProductPrioritiesSection({
  product,
  priorities,
}: DistributorProductPrioritiesSectionProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingPriorityId, setEditingPriorityId] = useState<number | null>(
    null,
  );
  const [priorityToDelete, setPriorityToDelete] =
    useState<DistributorProductPriority | null>(null);

  const [groupId, setGroupId] = useState<number | null>(null);
  const [distributorId, setDistributorId] = useState<number | null>(null);
  const [priority, setPriority] = useState<number | null>(null);

  const {
    data: groups = [],
    isLoading: isGroupsLoading,
    isError: isGroupsError,
  } = useGroupsActive();

  const {
    data: distributors = [],
    isLoading: isDistributorsLoading,
    isError: isDistributorsError,
  } = useDistributorsActive();

  const createPriority = useCreateDistributorProductPriority();
  const updatePriority = useUpdateDistributorProductPriority();
  const deletePriority = useDeleteDistributorProductPriority();

  // Mirrors the backend unique constraints: one row per
  // (group, product, distributor) and per (group, product, priority).
  // Only active rows are listed here; the backend still rejects clashes
  // with inactive ones and the error toast explains it.
  const distributorAlreadyConfigured =
    groupId !== null &&
    distributorId !== null &&
    priorities.some(
      (item) =>
        item.group_id === groupId && item.distributor_id === distributorId,
    );

  const priorityAlreadyConfigured =
    groupId !== null &&
    priority !== null &&
    priorities.some(
      (item) => item.group_id === groupId && item.priority === priority,
    );

  const isPriorityValid =
    priority !== null && Number.isInteger(priority) && priority >= 1;

  const resetForm = () => {
    setGroupId(null);
    setDistributorId(null);
    setPriority(null);
    setIsAdding(false);
  };

  const handleCreate = async () => {
    if (
      groupId === null ||
      distributorId === null ||
      priority === null ||
      !isPriorityValid ||
      distributorAlreadyConfigured ||
      priorityAlreadyConfigured
    ) {
      return;
    }

    try {
      await createPriority.mutateAsync({
        group_id: groupId,
        product_id: product.id,
        distributor_id: distributorId,
        priority,
        is_active: true,
      });
    } catch {
      // The mutation hook already showed the error; keep the form open.
      return;
    }

    resetForm();
  };

  const handleToggleActive = async (
    priorityRule: DistributorProductPriority,
  ) => {
    try {
      await updatePriority.mutateAsync({
        id: priorityRule.id,
        data: {
          is_active: !priorityRule.is_active,
        },
      });
    } catch {
      // Error toast is shown by the mutation hook.
    }
  };

  const handleConfirmDelete = async () => {
    if (!priorityToDelete) {
      return;
    }

    try {
      await deletePriority.mutateAsync(priorityToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setPriorityToDelete(null);
    }
  };

  return (
    <MasterSection
      title={`Distributor Priority Configuration (${priorities.length})`}
      action={
        !isAdding ? (
          <MasterAddButton
            size="sm"
            label="Add Priority"
            onClick={() => setIsAdding(true)}
          />
        ) : undefined
      }
    >
      <div className="space-y-4">
        {isAdding && (
          <MasterInlineForm
            title="Add Distributor Product Priority"
            onClose={resetForm}
            disabled={createPriority.isPending}
          >
            <div className="grid gap-4 md:grid-cols-3">
              <MasterDataSelector
                id="product-priority-group"
                label="Group"
                placeholder="Select group"
                value={groupId ?? undefined}
                onChange={(value) => setGroupId(value ?? null)}
                options={groups}
                isLoading={isGroupsLoading}
                error={isGroupsError ? "Failed to load groups." : undefined}
                getOptionLabel={(group) => group.name}
                getOptionValue={(group) => group.id}
                required
              />

              <MasterDataSelector
                id="product-priority-distributor"
                label="Distributor"
                placeholder="Select distributor"
                value={distributorId ?? undefined}
                onChange={(value) => setDistributorId(value ?? null)}
                options={distributors}
                isLoading={isDistributorsLoading}
                error={
                  isDistributorsError
                    ? "Failed to load distributors."
                    : undefined
                }
                getOptionLabel={(distributor) => distributor.name}
                getOptionValue={(distributor) => distributor.id}
                required
              />

              <MasterField
                label="Priority"
                htmlFor="product-priority-value"
                required
              >
                <Input
                  id="product-priority-value"
                  type="number"
                  min={1}
                  step={1}
                  value={priority ?? ""}
                  onChange={(event) =>
                    setPriority(
                      event.target.value ? Number(event.target.value) : null,
                    )
                  }
                  placeholder="Enter priority"
                />
              </MasterField>
            </div>

            <p className="text-xs text-muted-foreground">
              This priority is configured for {product.master_brand.name} ·{" "}
              {product.master_product_group.name} · {product.code}.
            </p>

            {priority !== null && !isPriorityValid && (
              <p className="text-sm text-destructive">
                Priority must be a whole number of 1 or more.
              </p>
            )}
            {distributorAlreadyConfigured && (
              <p className="text-sm text-destructive">
                This distributor is already configured for this product in this
                group.
              </p>
            )}
            {priorityAlreadyConfigured && (
              <p className="text-sm text-destructive">
                This priority is already configured for this product in this
                group.
              </p>
            )}

            <MasterFormFooter
              isSubmitting={createPriority.isPending}
              canSubmit={
                groupId !== null &&
                distributorId !== null &&
                isPriorityValid &&
                !distributorAlreadyConfigured &&
                !priorityAlreadyConfigured
              }
              submitLabel="Add Priority"
              pendingLabel="Adding..."
              onCancel={resetForm}
              onSubmit={handleCreate}
            />
          </MasterInlineForm>
        )}

        <MasterTable
          headers={[
            {
              label: "Group",
            },
            {
              label: "Distributor",
            },
            {
              label: "Priority",
              align: "center",
            },
            {
              label: "Status",
              align: "center",
            },
          ]}
          hasActions
          empty={priorities.length === 0}
          emptyMessage="No distributor product priorities configured for this product."
        >
          {priorities.map((priorityRule) => (
            <Fragment key={priorityRule.id}>
              <MasterTableRow>
                <MasterTableCell className="font-medium">
                  {priorityRule.group.name}
                </MasterTableCell>

                <MasterTableCell>
                  {priorityRule.distributor.name}
                </MasterTableCell>

                <MasterTableCell align="center">
                  {priorityRule.priority}
                </MasterTableCell>

                <MasterTableCell align="center">
                  <MasterStatusBadge active={priorityRule.is_active} />
                </MasterTableCell>

                <MasterTableActions
                  entity="priority"
                  onEdit={() =>
                    setEditingPriorityId(
                      editingPriorityId === priorityRule.id
                        ? null
                        : priorityRule.id,
                    )
                  }
                  onDelete={() => setPriorityToDelete(priorityRule)}
                  isDeleting={deletePriority.isPending}
                />
              </MasterTableRow>

              {editingPriorityId === priorityRule.id && (
                <MasterTableRow>
                  <MasterTableCell colSpan={5} className="bg-muted/20">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleActive(priorityRule)}
                      disabled={updatePriority.isPending}
                    >
                      {priorityRule.is_active ? "Deactivate" : "Activate"}
                    </Button>
                  </MasterTableCell>
                </MasterTableRow>
              )}
            </Fragment>
          ))}
        </MasterTable>

        <MasterConfirmDialog
          open={priorityToDelete !== null}
          title="Delete priority"
          description="Delete this distributor product priority? This cannot be undone."
          isPending={deletePriority.isPending}
          onConfirm={handleConfirmDelete}
          onCancel={() => setPriorityToDelete(null)}
        />
      </div>
    </MasterSection>
  );
}
