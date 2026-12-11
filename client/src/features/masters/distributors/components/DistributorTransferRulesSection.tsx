import { useState } from "react";
import {
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterSection,
  MasterDataSelector,
  MasterConfirmDialog,
  MasterActiveField,
  MasterAddButton,
  MasterFormFooter,
  MasterInlineForm,
  MasterStatusBadge,
} from "../../shared/components";
import { useCreateTransferRule } from "../mutations/useCreateTransferRule";
import { useUpdateTransferRule } from "../mutations/useUpdateTransferRule";
import { useDeleteTransferRule } from "../mutations/useDeleteTransferRule";

import type {
  Distributor,
  DistributorTransferRule,
} from "../types/distributors.types";

interface DistributorTransferRulesSectionProps {
  rules: DistributorTransferRule[];
  distributors: Pick<Distributor, "id" | "name" | "is_active">[];
  isLoading?: boolean;
}

export function DistributorTransferRulesSection({
  rules,
  distributors,
  isLoading = false,
}: DistributorTransferRulesSectionProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);

  const [supplierDistributorId, setSupplierDistributorId] = useState<
    number | null
  >(null);

  const [ownerDistributorId, setOwnerDistributorId] = useState<number | null>(
    null,
  );

  const [isActive, setIsActive] = useState(true);
  const [ruleToDelete, setRuleToDelete] =
    useState<DistributorTransferRule | null>(null);

  const createRule = useCreateTransferRule();
  const updateRule = useUpdateTransferRule();
  const deleteRule = useDeleteTransferRule();

  const editingRule = rules.find((rule) => rule.id === editingRuleId) ?? null;

  // Inactive distributors cannot be newly picked, but a rule that already
  // uses one must still show it while being edited.
  const selectableDistributors = distributors.filter(
    (distributor) =>
      distributor.is_active ||
      distributor.id === supplierDistributorId ||
      distributor.id === ownerDistributorId,
  );

  // Mirrors the backend checks: supplier != owner, and the pair is unique.
  const isSameDistributor =
    supplierDistributorId !== null &&
    supplierDistributorId === ownerDistributorId;

  const isDuplicate =
    supplierDistributorId !== null &&
    ownerDistributorId !== null &&
    rules.some(
      (rule) =>
        rule.id !== editingRuleId &&
        rule.supplier_distributor_id === supplierDistributorId &&
        rule.owner_distributor_id === ownerDistributorId,
    );

  const resetForm = () => {
    setIsAdding(false);
    setEditingRuleId(null);
    setSupplierDistributorId(null);
    setOwnerDistributorId(null);
    setIsActive(true);
  };

  const handleAdd = () => {
    resetForm();
    setIsAdding(true);
  };

  const handleEdit = (rule: DistributorTransferRule) => {
    setEditingRuleId(rule.id);
    setSupplierDistributorId(rule.supplier_distributor_id);
    setOwnerDistributorId(rule.owner_distributor_id);
    setIsActive(rule.is_active);
    setIsAdding(true);
  };

  const handleSubmit = async () => {
    if (
      supplierDistributorId === null ||
      ownerDistributorId === null ||
      isSameDistributor ||
      isDuplicate
    ) {
      return;
    }

    const data = {
      supplier_distributor_id: supplierDistributorId,
      owner_distributor_id: ownerDistributorId,
      is_active: isActive,
    };

    try {
      if (editingRule) {
        await updateRule.mutateAsync({ id: editingRule.id, data });
      } else {
        await createRule.mutateAsync(data);
      }
    } catch {
      // The mutation hook already showed the error; keep the form open so
      // the user's input is not lost.
      return;
    }

    resetForm();
  };

  const handleConfirmDelete = async () => {
    if (!ruleToDelete) {
      return;
    }

    try {
      await deleteRule.mutateAsync(ruleToDelete.id);

      if (editingRuleId === ruleToDelete.id) {
        resetForm();
      }
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setRuleToDelete(null);
    }
  };

  const isSaving = createRule.isPending || updateRule.isPending;

  if (isLoading) {
    return (
      <div className="p-4 text-sm text-muted-foreground">
        Loading transfer rules...
      </div>
    );
  }

  return (
    <MasterSection
      title="Distributor Transfer Rules"
      description="Configure which distributors are allowed to transfer supply to other distributors."
      action={
        !isAdding ? (
          <MasterAddButton
            size="sm"
            label="Add Transfer Rule"
            onClick={handleAdd}
          />
        ) : undefined
      }
    >
      {isAdding && (
        <MasterInlineForm
          title={editingRule ? "Edit Transfer Rule" : "Add Transfer Rule"}
          onClose={resetForm}
          disabled={isSaving}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <MasterDataSelector
              id="transfer-supplier"
              label="Supplier Distributor"
              placeholder="Select supplier distributor"
              value={supplierDistributorId ?? undefined}
              onChange={(value) => setSupplierDistributorId(value ?? null)}
              options={selectableDistributors}
              isLoading={false}
              required
              getOptionLabel={(distributor) => distributor.name}
              getOptionValue={(distributor) => distributor.id}
            />

            <MasterDataSelector
              id="transfer-owner"
              label="Owner Distributor"
              placeholder="Select owner distributor"
              value={ownerDistributorId ?? undefined}
              onChange={(value) => setOwnerDistributorId(value ?? null)}
              options={selectableDistributors}
              isLoading={false}
              required
              getOptionLabel={(distributor) => distributor.name}
              getOptionValue={(distributor) => distributor.id}
            />
          </div>

          {isSameDistributor && (
            <p className="text-sm text-destructive">
              Supplier and owner distributors must be different.
            </p>
          )}

          {isDuplicate && (
            <p className="text-sm text-destructive">
              A transfer rule for this supplier and owner already exists.
            </p>
          )}

          <MasterActiveField
            id="transfer-rule-active"
            checked={isActive}
            onCheckedChange={setIsActive}
            disabled={isSaving}
          />

          <MasterFormFooter
            isSubmitting={isSaving}
            canSubmit={
              supplierDistributorId !== null &&
              ownerDistributorId !== null &&
              !isSameDistributor &&
              !isDuplicate
            }
            submitLabel={editingRule ? "Update Rule" : "Add Rule"}
            onCancel={resetForm}
            onSubmit={handleSubmit}
          />
        </MasterInlineForm>
      )}

      <MasterTable
        headers={[
          {
            label: "Supplier Distributor",
          },
          {
            label: "Owner Distributor",
          },
          { label: "Status", align: "center" },
        ]}
        hasActions
        empty={rules.length === 0}
        emptyMessage="No transfer rules configured."
      >
        {rules.map((rule) => {
          const supplier =
            rule.supplier_distributor ??
            distributors.find(
              (distributor) => distributor.id === rule.supplier_distributor_id,
            );

          const owner =
            rule.owner_distributor ??
            distributors.find(
              (distributor) => distributor.id === rule.owner_distributor_id,
            );

          return (
            <MasterTableRow key={rule.id}>
              <MasterTableCell className="font-medium">
                {supplier?.name ??
                  `Distributor #${rule.supplier_distributor_id}`}
              </MasterTableCell>

              <MasterTableCell className="font-medium">
                {owner?.name ?? `Distributor #${rule.owner_distributor_id}`}
              </MasterTableCell>

              <MasterTableCell align="center">
                <MasterStatusBadge active={rule.is_active} />
              </MasterTableCell>

              <MasterTableActions
                entity="transfer rule"
                onEdit={() => handleEdit(rule)}
                onDelete={() => setRuleToDelete(rule)}
                isDeleting={deleteRule.isPending}
              />
            </MasterTableRow>
          );
        })}
      </MasterTable>

      <MasterConfirmDialog
        open={ruleToDelete !== null}
        title="Delete transfer rule"
        description="Delete this transfer rule? This cannot be undone."
        isPending={deleteRule.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setRuleToDelete(null)}
      />
    </MasterSection>
  );
}
