import { useState } from "react";
import { Button } from "@/shared/components/ui/button";

import {
  MasterSection,
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterAddButton,
  MasterConfirmDialog,
  MasterDataSelector,
  MasterFormFooter,
  MasterInlineForm,
  MasterStatusBadge,
} from "../../shared/components";

import type {
  ProductConfiguration,
  ProductTrayRule,
} from "../types/products.types";
import { useCreateTrayRule } from "../mutations/useCreateTrayRule";
import { useUpdateTrayRule } from "../mutations/useUpdateTrayRule";
import { useDeleteTrayRule } from "../mutations/useDeleteTrayRule";
import { useTrays } from "../../trays/queries/useTrays";
import React from "react";

interface TrayConfigurationSectionProps {
  product: ProductConfiguration;
  trayRules: ProductTrayRule[];
}

export function TrayConfigurationSection({
  product,
  trayRules,
}: TrayConfigurationSectionProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [ruleToDelete, setRuleToDelete] = useState<ProductTrayRule | null>(
    null,
  );
  // Placeholder until tray-type/master selection is wired.
  const [trayTypeId, setTrayTypeId] = useState<number | null>(null);

  const {
    data: trays = [],
    isLoading: isTraysLoading,
    isError: isTraysError,
  } = useTrays();

  const availableTrays = trays.filter(
    (tray) => tray.is_active && tray.brand_id === product.brand_id,
  );
  const createTrayRule = useCreateTrayRule(product.id);
  const updateTrayRule = useUpdateTrayRule(product.id);
  const deleteTrayRule = useDeleteTrayRule(product.id);

  // F-11: inactive tray rules stay visible so they can be reviewed and reactivated.
  const activeRules = trayRules;

  const handleCreate = async () => {
    if (!trayTypeId) {
      return;
    }

    const data = {
      brand_id: product.brand_id,
      product_group_id: product.product_group_id,
      tray_type_id: trayTypeId,
      applies_to_packaging: true,
      is_active: true,
      ...(product.product_type_id !== null && {
        product_type_id: product.product_type_id,
      }),
      ...(product.packaging_type_id !== null && {
        packaging_type_id: product.packaging_type_id,
      }),
    };

    try {
      await createTrayRule.mutateAsync(data);
    } catch {
      // The mutation hook already showed the error; keep the form open.
      return;
    }

    setTrayTypeId(null);
    setIsAdding(false);
  };

  const handleToggleActive = async (rule: ProductTrayRule) => {
    try {
      await updateTrayRule.mutateAsync({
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
      await deleteTrayRule.mutateAsync(ruleToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setRuleToDelete(null);
    }
  };

  return (
    <MasterSection
      title={`Tray Configuration (${activeRules.length})`}
      action={
        !isAdding ? (
          <MasterAddButton
            size="sm"
            label="Add Tray Type"
            onClick={() => setIsAdding(true)}
          />
        ) : undefined
      }
    >
      {isAdding && (
        <MasterInlineForm
          title="Add Tray Configuration"
          onClose={() => {
            setIsAdding(false);
            setTrayTypeId(null);
          }}
          disabled={createTrayRule.isPending}
        >
          <MasterDataSelector
            id="tray-config-type"
            label="Tray Type"
            placeholder="Select tray type"
            value={trayTypeId ?? undefined}
            onChange={(value) => setTrayTypeId(value ?? null)}
            options={availableTrays}
            isLoading={isTraysLoading}
            error={isTraysError ? "Failed to load tray types." : undefined}
            description={`This rule applies to ${product.master_brand.name} · ${product.master_product_group.name}${product.master_packaging_type ? ` · ${product.master_packaging_type.name}` : ""}`}
            getOptionLabel={(tray) =>
              tray.description
                ? `${tray.color} — ${tray.description}`
                : tray.color
            }
            getOptionValue={(tray) => tray.id}
          />

          <MasterFormFooter
            isSubmitting={createTrayRule.isPending}
            canSubmit={!!trayTypeId}
            submitLabel="Add Tray Type"
            pendingLabel="Adding..."
            onCancel={() => {
              setIsAdding(false);
              setTrayTypeId(null);
            }}
            onSubmit={handleCreate}
          />
        </MasterInlineForm>
      )}

      <MasterTable
        headers={[
          { label: "Tray Type" },
          { label: "Description" },
          { label: "Packaging" },
          { label: "Status", align: "center" },
        ]}
        hasActions
        empty={activeRules.length === 0}
        emptyMessage="No tray types configured."
      >
        {activeRules.map((rule) => (
          <React.Fragment key={rule.id}>
            <MasterTableRow>
              <MasterTableCell className="font-medium">
                {rule.master_tray_type.color}
              </MasterTableCell>

              <MasterTableCell className="text-muted-foreground">
                {rule.master_tray_type.description || "—"}
              </MasterTableCell>

              <MasterTableCell className="text-muted-foreground">
                {rule.applies_to_packaging ? "This packaging" : "All packaging"}
              </MasterTableCell>

              <MasterTableCell align="center">
                <MasterStatusBadge active={rule.is_active} />
              </MasterTableCell>

              <MasterTableActions
                entity="tray rule"
                name={`${rule.master_tray_type.color} tray rule`}
                onEdit={() =>
                  setEditingRuleId(editingRuleId === rule.id ? null : rule.id)
                }
                onDelete={() => setRuleToDelete(rule)}
                isDeleting={deleteTrayRule.isPending}
              />
            </MasterTableRow>

            {editingRuleId === rule.id && (
              <MasterTableRow>
                <MasterTableCell colSpan={5} className="bg-muted/20">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleToggleActive(rule)}
                    disabled={updateTrayRule.isPending}
                  >
                    {rule.is_active ? "Deactivate" : "Activate"}
                  </Button>
                </MasterTableCell>
              </MasterTableRow>
            )}
          </React.Fragment>
        ))}
      </MasterTable>

      <MasterConfirmDialog
        open={ruleToDelete !== null}
        title="Remove tray rule"
        description="Remove this tray rule? This cannot be undone."
        confirmLabel="Remove"
        isPending={deleteTrayRule.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setRuleToDelete(null)}
      />
    </MasterSection>
  );
}
