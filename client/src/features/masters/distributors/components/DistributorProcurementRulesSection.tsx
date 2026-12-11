import { Fragment, useState } from "react";
import { Button } from "@/shared/components/ui/button";
import {
  MasterSection,
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterDataSelector,
  MasterConfirmDialog,
  MasterAddButton,
  MasterInlineForm,
  MasterFormFooter,
  MasterStatusBadge,
} from "../../shared/components";

import type { DistributorProcurementRule } from "../types/distributors.types";

import { useCreateProcurementRule } from "../mutations/useCreateProcurementRule";
import { useUpdateProcurementRule } from "../mutations/useUpdateProcurementRule";
import { useDeleteProcurementRule } from "../mutations/useDeleteProcurementRule";

import { useBrandsActive } from "../../brands/queries/useBrands";
import { useProductGroups } from "../../product-groups/queries/useProductGroups";

interface DistributorProcurementRulesSectionProps {
  distributorId: number;
  procurementRules: DistributorProcurementRule[];
}

export function DistributorProcurementRulesSection({
  distributorId,
  procurementRules,
}: DistributorProcurementRulesSectionProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [ruleToDelete, setRuleToDelete] =
    useState<DistributorProcurementRule | null>(null);

  const [brandId, setBrandId] = useState<number | null>(null);
  const [productGroupId, setProductGroupId] = useState<number | null>(null);

  const {
    data: brands = [],
    isLoading: isBrandsLoading,
    isError: isBrandsError,
  } = useBrandsActive();

  const {
    data: productGroups = [],
    isLoading: isProductGroupsLoading,
    isError: isProductGroupsError,
  } = useProductGroups();

  const createProcurementRule = useCreateProcurementRule(distributorId);
  const updateProcurementRule = useUpdateProcurementRule(distributorId);
  const deleteProcurementRule = useDeleteProcurementRule(distributorId);

  // The backend rejects a rule whose category differs from its product
  // group's category (400), so the category is derived, never chosen.
  const selectedGroup =
    productGroups.find((group) => group.id === productGroupId) ?? null;

  const existingRule =
    brandId !== null && selectedGroup !== null
      ? procurementRules.find(
          (rule) =>
            rule.brand_id === brandId &&
            rule.product_group_id === selectedGroup.id &&
            rule.category === selectedGroup.category,
        )
      : undefined;

  const resetForm = () => {
    setBrandId(null);
    setProductGroupId(null);
  };

  const handleCancelAdd = () => {
    setIsAdding(false);
    resetForm();
  };

  const handleCreate = async () => {
    if (brandId === null || selectedGroup === null || existingRule) {
      return;
    }

    try {
      await createProcurementRule.mutateAsync({
        distributor_id: distributorId,
        brand_id: brandId,
        product_group_id: selectedGroup.id,
        category: selectedGroup.category,
        is_active: true,
      });
    } catch {
      // The mutation hook already showed the error; keep the form open.
      return;
    }

    resetForm();
    setIsAdding(false);
  };

  const handleToggleActive = async (rule: DistributorProcurementRule) => {
    try {
      await updateProcurementRule.mutateAsync({
        id: rule.id,
        data: {
          is_active: !rule.is_active,
        },
      });
    } catch {
      // Error toast is shown by the mutation hook.
      return;
    }

    setEditingRuleId(null);
  };

  const handleConfirmDelete = async () => {
    if (!ruleToDelete) {
      return;
    }

    try {
      await deleteProcurementRule.mutateAsync(ruleToDelete.id);

      if (editingRuleId === ruleToDelete.id) {
        setEditingRuleId(null);
      }
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setRuleToDelete(null);
    }
  };

  return (
    <MasterSection
      title={`Procurement Rules (${procurementRules.length})`}
      description="Configure which product groups this distributor is eligible to procure."
      action={
        !isAdding ? (
          <MasterAddButton
            size="sm"
            label="Add Procurement Rule"
            onClick={() => setIsAdding(true)}
          />
        ) : undefined
      }
    >
      {isAdding && (
        <MasterInlineForm
          title="Add Procurement Rule"
          onClose={handleCancelAdd}
          disabled={createProcurementRule.isPending}
        >
          {/* Brand */}
          <MasterDataSelector
            label="Brand"
            placeholder={isBrandsLoading ? "Loading brands..." : "Select brand"}
            value={brandId ?? undefined}
            onChange={(value) => setBrandId(value ?? null)}
            options={brands}
            isLoading={isBrandsLoading}
            error={isBrandsError ? "Failed to load brands." : undefined}
            required
            getOptionLabel={(brand) => brand.name}
            getOptionValue={(brand) => brand.id}
          />

          {/* Product Group */}
          <MasterDataSelector
            label="Product Group"
            id="procurement-group"
            placeholder={
              isProductGroupsLoading
                ? "Loading product groups..."
                : "Select product group"
            }
            value={productGroupId ?? undefined}
            onChange={(value) => setProductGroupId(value ?? null)}
            options={productGroups}
            isLoading={isProductGroupsLoading}
            error={
              isProductGroupsError
                ? "Failed to load product groups."
                : undefined
            }
            required
            getOptionLabel={(group) => `${group.name} (${group.category})`}
            getOptionValue={(group) => group.id}
          />

          {selectedGroup && (
            <p className="text-xs text-muted-foreground">
              Supply category is taken from the product group:{" "}
              {selectedGroup.category}.
            </p>
          )}

          {existingRule && (
            <p className="text-sm text-destructive">
              {existingRule.is_active
                ? "This procurement rule already exists."
                : "This procurement rule already exists but is inactive. Activate it instead."}
            </p>
          )}

          <MasterFormFooter
            isSubmitting={createProcurementRule.isPending}
            canSubmit={
              brandId !== null &&
              selectedGroup !== null &&
              existingRule === undefined
            }
            submitLabel="Add Procurement Rule"
            pendingLabel="Adding..."
            onCancel={handleCancelAdd}
            onSubmit={handleCreate}
          />
        </MasterInlineForm>
      )}

      <MasterTable
        headers={[
          { label: "Brand" },
          { label: "Product Group" },
          { label: "Category" },
          { label: "Status", align: "center" },
        ]}
        hasActions
        empty={procurementRules.length === 0}
        emptyMessage="No procurement rules configured for this distributor."
      >
        {procurementRules.map((rule) => (
          <Fragment key={rule.id}>
            <MasterTableRow>
              <MasterTableCell className="font-medium">
                {rule.master_brand?.name ?? `Brand #${rule.brand_id}`}
              </MasterTableCell>

              <MasterTableCell>
                {rule.master_product_group?.name ??
                  `Product Group #${rule.product_group_id}`}
              </MasterTableCell>

              <MasterTableCell>{rule.category}</MasterTableCell>

              <MasterTableCell align="center">
                <MasterStatusBadge
                  active={rule.is_active}
                  activeLabel="Eligible"
                />
              </MasterTableCell>

              <MasterTableActions
                entity="procurement rule"
                onEdit={() =>
                  setEditingRuleId(editingRuleId === rule.id ? null : rule.id)
                }
                onDelete={() => setRuleToDelete(rule)}
                isDeleting={deleteProcurementRule.isPending}
              />
            </MasterTableRow>

            {editingRuleId === rule.id && (
              <MasterTableRow>
                <MasterTableCell colSpan={5} className="bg-muted/20">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleToggleActive(rule)}
                    disabled={updateProcurementRule.isPending}
                  >
                    {rule.is_active ? "Deactivate" : "Activate"}
                  </Button>
                </MasterTableCell>
              </MasterTableRow>
            )}
          </Fragment>
        ))}
      </MasterTable>

      <MasterConfirmDialog
        open={ruleToDelete !== null}
        title="Delete procurement rule"
        description="Delete this procurement rule? This cannot be undone."
        isPending={deleteProcurementRule.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setRuleToDelete(null)}
      />
    </MasterSection>
  );
}
