import { useState } from "react";
import { Input } from "@/shared/components/ui/input";
import {
  MasterActiveField,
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

import { useCreateDistributorProductPriority } from "../mutations/useCreateDistributorProductPriority";
import { useUpdateDistributorProductPriority } from "../mutations/useUpdateDistributorProductPriority";
import { useDeleteDistributorProductPriority } from "../mutations/useDeleteDistributorProductPriority";

import type { Product } from "../../products/types/products.types";
import type { DistributorProductPriority } from "../types/groups.types";
import { Badge } from "@/shared/components/ui/badge";

interface DistributorProductPrioritiesSectionProps {
  groupId: number;
  groupName: string;
  priorities: DistributorProductPriority[];
  products: Product[];
  distributors: {
    id: number;
    name: string;
    is_active?: boolean;
  }[];
  isLoading?: boolean;
}

export function DistributorProductPrioritiesSection({
  groupId,
  groupName,
  priorities,
  products,
  distributors,
  isLoading = false,
}: DistributorProductPrioritiesSectionProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingPriorityId, setEditingPriorityId] = useState<number | null>(
    null,
  );

  const [productId, setProductId] = useState<number | null>(null);
  const [distributorId, setDistributorId] = useState<number | null>(null);
  const [priority, setPriority] = useState<number | null>(null);
  const [isActive, setIsActive] = useState(true);
  const [priorityToDelete, setPriorityToDelete] =
    useState<DistributorProductPriority | null>(null);

  const createPriority = useCreateDistributorProductPriority();

  const updatePriority = useUpdateDistributorProductPriority();

  const deletePriority = useDeleteDistributorProductPriority();

  const editingPriority =
    priorities.find((item) => item.id === editingPriorityId) ?? null;

  // Inactive distributors cannot be newly picked, but the one a priority
  // already uses must stay selectable while editing it.
  const selectableDistributors = distributors.filter(
    (distributor) =>
      distributor.is_active !== false || distributor.id === distributorId,
  );

  const resetForm = () => {
    setIsAdding(false);
    setEditingPriorityId(null);
    setProductId(null);
    setDistributorId(null);
    setPriority(null);
    setIsActive(true);
  };

  const handleAdd = () => {
    resetForm();
    setIsAdding(true);
  };

  const handleEdit = (item: DistributorProductPriority) => {
    setEditingPriorityId(item.id);
    setProductId(item.product_id);
    setDistributorId(item.distributor_id);
    setPriority(item.priority);
    setIsActive(item.is_active);
    setIsAdding(true);
  };

  // Mirrors the backend unique constraints; the row being edited is ignored.
  const distributorAlreadyConfigured =
    productId !== null &&
    distributorId !== null &&
    priorities.some(
      (item) =>
        item.id !== editingPriorityId &&
        item.product_id === productId &&
        item.distributor_id === distributorId,
    );

  const priorityAlreadyConfigured =
    productId !== null &&
    priority !== null &&
    priorities.some(
      (item) =>
        item.id !== editingPriorityId &&
        item.product_id === productId &&
        item.priority === priority,
    );

  const isPriorityValid =
    priority !== null && Number.isInteger(priority) && priority >= 1;

  const handleSubmit = async () => {
    if (
      productId === null ||
      distributorId === null ||
      priority === null ||
      !isPriorityValid ||
      distributorAlreadyConfigured ||
      priorityAlreadyConfigured
    ) {
      return;
    }

    try {
      if (editingPriority) {
        await updatePriority.mutateAsync({
          id: editingPriority.id,
          data: {
            group_id: groupId,
            product_id: productId,
            distributor_id: distributorId,
            priority,
            is_active: isActive,
          },
        });
      } else {
        await createPriority.mutateAsync({
          group_id: groupId,
          product_id: productId,
          distributor_id: distributorId,
          priority,
          is_active: isActive,
        });
      }
    } catch {
      // The mutation hook already showed the error; keep the form open so
      // the user's input is not lost.
      return;
    }

    resetForm();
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

  const isSaving = createPriority.isPending || updatePriority.isPending;

  if (isLoading) {
    return (
      <div className="p-4 text-sm text-muted-foreground">
        Loading distributor product priorities...
      </div>
    );
  }

  return (
    <MasterSection
      title={`${groupName} — Distributor Product Priorities`}
      description="Configure distributor priority for each product in this group."
      action={
        !isAdding ? (
          <MasterAddButton size="sm" label="Add Priority" onClick={handleAdd} />
        ) : undefined
      }
    >
      {isAdding && (
        <MasterInlineForm
          title={editingPriority ? "Edit Priority" : "Add Priority"}
          onClose={resetForm}
          disabled={isSaving}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <MasterDataSelector
              id="priority-product"
              label="Product"
              placeholder="Select product"
              value={productId ?? undefined}
              onChange={(value) => setProductId(value ?? null)}
              options={products}
              isLoading={false}
              disabled={Boolean(editingPriority)}
              required
              getOptionLabel={(product) => product.code}
              getOptionValue={(product) => product.id}
            />

            <MasterDataSelector
              id="priority-distributor"
              label="Distributor"
              placeholder="Select distributor"
              value={distributorId ?? undefined}
              onChange={(value) => setDistributorId(value ?? null)}
              options={selectableDistributors}
              isLoading={false}
              required
              getOptionLabel={(distributor) => distributor.name}
              getOptionValue={(distributor) => distributor.id}
            />

            <MasterField label="Priority" htmlFor="priority-value" required>
              <Input
                id="priority-value"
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

          <MasterActiveField
            id="priority-active"
            checked={isActive}
            onCheckedChange={setIsActive}
            disabled={isSaving}
          />

          {priority !== null && !isPriorityValid && (
            <p className="text-sm text-destructive">
              Priority must be a whole number of 1 or more.
            </p>
          )}

          {distributorAlreadyConfigured && (
            <p className="text-sm text-destructive">
              This distributor is already configured for this product.
            </p>
          )}

          {priorityAlreadyConfigured && (
            <p className="text-sm text-destructive">
              This priority is already configured for this product.
            </p>
          )}

          <MasterFormFooter
            isSubmitting={isSaving}
            canSubmit={
              productId !== null &&
              distributorId !== null &&
              isPriorityValid &&
              !distributorAlreadyConfigured &&
              !priorityAlreadyConfigured
            }
            submitLabel={editingPriority ? "Update Priority" : "Add Priority"}
            onCancel={resetForm}
            onSubmit={handleSubmit}
          />
        </MasterInlineForm>
      )}

      <MasterTable
        headers={[
          { label: "Product" },
          { label: "Distributor" },
          { label: "Priority", align: "center" },
          { label: "Status", align: "center" },
        ]}
        hasActions
        empty={priorities.length === 0}
        emptyMessage="No distributor product priorities configured."
      >
        {priorities.map((item) => {
          const product = products.find(
            (product) => product.id === item.product_id,
          );
          const distributor = distributors.find(
            (distributor) => distributor.id === item.distributor_id,
          );

          return (
            <MasterTableRow key={item.id}>
              <MasterTableCell className="font-medium">
                {product?.code ??
                  item.product?.code ??
                  `Product #${item.product_id}`}
              </MasterTableCell>

              <MasterTableCell>
                {distributor?.name ??
                  item.distributor?.name ??
                  `Distributor #${item.distributor_id}`}
              </MasterTableCell>

              <MasterTableCell align="center">
                <Badge variant="secondary">{item.priority}</Badge>
              </MasterTableCell>

              <MasterTableCell align="center">
                <MasterStatusBadge active={item.is_active} />
              </MasterTableCell>

              <MasterTableActions
                entity="priority"
                onEdit={() => handleEdit(item)}
                onDelete={() => setPriorityToDelete(item)}
                isDeleting={deletePriority.isPending}
              />
            </MasterTableRow>
          );
        })}
      </MasterTable>

      <MasterConfirmDialog
        open={priorityToDelete !== null}
        title="Delete priority"
        description="Delete this distributor product priority? This cannot be undone."
        isPending={deletePriority.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPriorityToDelete(null)}
      />
    </MasterSection>
  );
}
