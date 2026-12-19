import { Fragment, useState } from "react";
import { Button } from "@/shared/components/ui/button";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterDataSelector,
  MasterFormFooter,
  MasterInlineForm,
  MasterSection,
  MasterStatusBadge,
  MasterTable,
  MasterTableActions,
  MasterTableCell,
  MasterTableRow,
} from "../../shared/components";

import type {
  DistributorProcurementRule,
  ProductConfiguration,
} from "../types/products.types";

import { useCreateProcurementRule } from "../mutations/useCreateProcurementRule";
import { useUpdateProcurementRule } from "../mutations/useUpdateProcurementRule";
import { useDeleteProcurementRule } from "../mutations/useDeleteProcurementRule";
import { useDistributorsActive } from "../../distributors/queries/useDistributors";

interface ProcurementRulesSectionProps {
  product: ProductConfiguration;
  procurementRules: DistributorProcurementRule[];
}

export function ProcurementRulesSection({
  product,
  procurementRules,
}: ProcurementRulesSectionProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [ruleToDelete, setRuleToDelete] =
    useState<DistributorProcurementRule | null>(null);
  const [distributorId, setDistributorId] = useState<number | null>(null);

  const {
    data: distributors = [],
    isLoading: isDistributorsLoading,
    isError: isDistributorsError,
  } = useDistributorsActive();

  const createProcurementRule = useCreateProcurementRule(product.id);
  const updateProcurementRule = useUpdateProcurementRule(product.id);
  const deleteProcurementRule = useDeleteProcurementRule(product.id);

    // Only distributors without an active rule for this brand/group/category can
  // be added. Adding an inactive one reactivates it (F-11).
  const configuredDistributorIds = new Set(
    procurementRules
      .filter((rule) => rule.is_active)
      .map((rule) => rule.distributor_id),
  );

  const availableDistributors = distributors.filter(
    (distributor) => !configuredDistributorIds.has(distributor.id),
  );

  const closeForm = () => {
    setIsAdding(false);
    setDistributorId(null);
  };

  const handleCreate = async () => {
    if (distributorId === null) {
      return;
    }

    try {
      await createProcurementRule.mutateAsync({
        distributor_id: distributorId,
        brand_id: product.brand_id,
        product_group_id: product.product_group_id,
        category: product.master_product_group.category,
        is_active: true,
      });
    } catch {
      // The mutation hook already showed the error; keep the form open.
      return;
    }

    closeForm();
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
    }
  };

  const handleConfirmDelete = async () => {
    if (!ruleToDelete) {
      return;
    }

    try {
      await deleteProcurementRule.mutateAsync(ruleToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setRuleToDelete(null);
    }
  };

  return (
    <MasterSection
      title={`Procurement Configuration (${procurementRules.length})`}
      action={
        !isAdding ? (
          <MasterAddButton
            size="sm"
            label="Add Distributor"
            onClick={() => setIsAdding(true)}
          />
        ) : undefined
      }
    >
      <div className="space-y-4">
        {isAdding && (
          <MasterInlineForm
            title="Add Procurement Distributor"
            onClose={closeForm}
            disabled={createProcurementRule.isPending}
          >
            <MasterDataSelector
              id="procurement-distributor"
              label="Distributor"
              placeholder="Select distributor"
              value={distributorId ?? undefined}
              onChange={(value) => setDistributorId(value ?? null)}
              options={availableDistributors}
              isLoading={isDistributorsLoading}
              error={
                isDistributorsError ? "Failed to load distributors." : undefined
              }
              description={`This rule applies to ${product.master_brand.name} · ${product.master_product_group.name} · ${product.master_product_group.category}.`}
              getOptionLabel={(distributor) => distributor.name}
              getOptionValue={(distributor) => distributor.id}
            />

            <MasterFormFooter
              isSubmitting={createProcurementRule.isPending}
              canSubmit={distributorId !== null}
              submitLabel="Add Distributor"
              pendingLabel="Adding..."
              onCancel={closeForm}
              onSubmit={handleCreate}
            />
          </MasterInlineForm>
        )}

        <MasterTable
          headers={[
            {
              label: "Distributor",
            },
            {
              label: "Brand",
            },
            {
              label: "Product Group",
            },
            {
              label: "Category",
            },
            {
              label: "Status",
              align: "center",
            },
          ]}
          hasActions
          empty={procurementRules.length === 0}
          emptyMessage="No procurement rules configured for this product."
        >
          {procurementRules.map((rule) => (
            <Fragment key={rule.id}>
              <MasterTableRow>
                <MasterTableCell className="font-medium">
                  {rule.master_distributor.name}
                </MasterTableCell>

                <MasterTableCell>{rule.master_brand.name}</MasterTableCell>

                <MasterTableCell>
                  {rule.master_product_group.name}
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
                  <MasterTableCell colSpan={6} className="bg-muted/20">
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
      </div>
    </MasterSection>
  );
}
