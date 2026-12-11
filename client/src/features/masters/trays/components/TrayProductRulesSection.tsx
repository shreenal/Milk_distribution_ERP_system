import { useMemo, useState } from "react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import type { ProductTrayRule, TrayType } from "../types/trays.types";
import { useCreateTrayRule } from "../mutations/useCreateTrayRule";
import { useUpdateTrayRule } from "../mutations/useUpdateTrayRule";
import { useDeleteTrayRule } from "../mutations/useDeleteTrayRule";
import type { ProductGroup } from "../../product-groups/types/product-groups.types";
import type { ProductType } from "../../product-types/types/product-types.types";
import type { PackagingType } from "../../packaging-types/types/packaging-types.types";
import {
  MasterTable,
  MasterSection,
  MasterTableActions,
  MasterTableCell,
  MasterTableRow,
  MasterConfirmDialog,
  MasterAddButton,
  MasterActiveField,
  MasterDataSelector,
  MasterField,
  MasterFormFooter,
  MasterInlineForm,
  MasterStatusBadge,
} from "../../shared/components";

interface TrayProductRulesSectionProps {
  tray: TrayType;
  trayRules: ProductTrayRule[];

  productGroups: ProductGroup[];
  productTypes: ProductType[];
  packagingTypes: PackagingType[];

  onClose: () => void;
}

/**
 * The backend requires a rule's brand to be the tray type's brand (tray types
 * are brand-specific), so the brand is fixed here rather than selectable.
 * Other scope fields may be null, meaning "any".
 */
export function TrayProductRulesSection({
  tray,
  trayRules,
  productGroups,
  productTypes,
  packagingTypes,
  onClose,
}: TrayProductRulesSectionProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [ruleToDelete, setRuleToDelete] = useState<ProductTrayRule | null>(
    null,
  );

  const [productGroupId, setProductGroupId] = useState<number | null>(null);
  const [productTypeId, setProductTypeId] = useState<number | null>(null);
  const [packagingTypeId, setPackagingTypeId] = useState<number | null>(null);
  const [appliesToPackaging, setAppliesToPackaging] = useState(true);

  const createTrayRule = useCreateTrayRule();
  const updateTrayRule = useUpdateTrayRule();
  const deleteTrayRule = useDeleteTrayRule();

  const brandProductTypes = useMemo(
    () =>
      productTypes.filter(
        (productType) => productType.brand_id === tray.brand_id,
      ),
    [productTypes, tray.brand_id],
  );

  const rulesForTray = useMemo(
    () => trayRules.filter((rule) => rule.tray_type_id === tray.id),
    [trayRules, tray.id],
  );

  const activeRules = rulesForTray.filter((rule) => rule.is_active);

  const isPending =
    createTrayRule.isPending ||
    updateTrayRule.isPending ||
    deleteTrayRule.isPending;

  const resetForm = () => {
    setProductGroupId(null);
    setProductTypeId(null);
    setPackagingTypeId(null);
    setAppliesToPackaging(true);
    setIsFormOpen(false);
    setEditingRuleId(null);
  };

  const handleClose = () => {
    if (isPending) {
      return;
    }

    resetForm();
    onClose();
  };

  const handleSubmit = async () => {
    const scope = {
      brand_id: tray.brand_id,
      product_group_id: productGroupId,
      product_type_id: productTypeId,
      packaging_type_id: packagingTypeId,
      applies_to_packaging: appliesToPackaging,
    };

    try {
      if (editingRuleId !== null) {
        // null widens a field back to "any"; undefined would leave it as is.
        await updateTrayRule.mutateAsync({ id: editingRuleId, data: scope });
      } else {
        await createTrayRule.mutateAsync({
          ...scope,
          tray_type_id: tray.id,
          is_active: true,
        });
      }
    } catch {
      // The mutation hook already showed the error; keep the form open.
      return;
    }

    resetForm();
  };

  const handleEdit = (rule: ProductTrayRule) => {
    setEditingRuleId(rule.id);
    setProductGroupId(rule.product_group_id);
    setProductTypeId(rule.product_type_id);
    setPackagingTypeId(rule.packaging_type_id);
    setAppliesToPackaging(rule.applies_to_packaging);
    setIsFormOpen(true);
  };

  const handleToggleActive = async (rule: ProductTrayRule) => {
    try {
      await updateTrayRule.mutateAsync({
        id: rule.id,
        data: { is_active: !rule.is_active },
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

      if (editingRuleId === ruleToDelete.id) {
        resetForm();
      }
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setRuleToDelete(null);
    }
  };

  const nameOf = (id: number | null, list: { id: number; name: string }[]) =>
    id === null
      ? "Any"
      : (list.find((item) => item.id === id)?.name ?? "Unknown");

  return (
    <MasterSection
      title="Configure Tray"
      description={`${tray.master_brand.name} · ${tray.color}${
        tray.description ? ` · ${tray.description}` : ""
      }`}
      action={
        !isFormOpen ? (
          <MasterAddButton
            size="sm"
            label="Add Rule"
            onClick={() => setIsFormOpen(true)}
          />
        ) : undefined
      }
    >
      {isFormOpen && (
        <MasterInlineForm
          title={
            editingRuleId !== null ? "Edit Product Rule" : "Add Product Rule"
          }
          description='Leave a field as "Any" when the rule should apply broadly.'
          onClose={resetForm}
          disabled={isPending}
        >
          <div className="grid gap-4 md:grid-cols-2">
            <MasterField
              label="Brand"
              htmlFor="tray-rule-brand"
              description="Tray types are brand-specific, so rules always use the tray type's brand."
            >
              <Input
                id="tray-rule-brand"
                value={tray.master_brand.name}
                disabled
                readOnly
              />
            </MasterField>

            <MasterDataSelector
              id="tray-rule-product-group"
              label="Product Group"
              placeholder="Any product group"
              value={productGroupId ?? undefined}
              onChange={(value) => setProductGroupId(value ?? null)}
              options={productGroups}
              isLoading={false}
              noneLabel="Any"
              getOptionLabel={(group) => `${group.name} (${group.category})`}
              getOptionValue={(group) => group.id}
            />

            <MasterDataSelector
              id="tray-rule-product-type"
              label="Product Type"
              placeholder="Any product type"
              value={productTypeId ?? undefined}
              onChange={(value) => setProductTypeId(value ?? null)}
              options={brandProductTypes}
              isLoading={false}
              noneLabel="Any"
              getOptionLabel={(productType) => productType.name}
              getOptionValue={(productType) => productType.id}
            />

            <MasterDataSelector
              id="tray-rule-packaging-type"
              label="Packaging Type"
              placeholder="Any packaging type"
              value={packagingTypeId ?? undefined}
              onChange={(value) => setPackagingTypeId(value ?? null)}
              options={packagingTypes}
              isLoading={false}
              noneLabel="Any"
              getOptionLabel={(packagingType) => packagingType.name}
              getOptionValue={(packagingType) => packagingType.id}
            />
          </div>

          <MasterActiveField
            id="tray-rule-packaging-scope"
            label="Applies to packaging configuration"
            checked={appliesToPackaging}
            onCheckedChange={setAppliesToPackaging}
            disabled={isPending}
          />

          <MasterFormFooter
            isSubmitting={isPending}
            submitLabel={editingRuleId !== null ? "Update Rule" : "Add Rule"}
            onCancel={resetForm}
            onSubmit={handleSubmit}
          />
        </MasterInlineForm>
      )}

      <MasterTable
        headers={[
          { label: "Brand" },
          { label: "Product Group" },
          { label: "Product Type" },
          { label: "Packaging" },
          { label: "Packaging Scope" },
          { label: "Status", align: "center" },
        ]}
        hasActions
        empty={rulesForTray.length === 0}
        emptyMessage="No tray rules configured."
      >
        {rulesForTray.map((rule) => (
          <MasterTableRow key={rule.id}>
            <MasterTableCell>{tray.master_brand.name}</MasterTableCell>

            <MasterTableCell>
              {nameOf(rule.product_group_id, productGroups)}
            </MasterTableCell>

            <MasterTableCell>
              {nameOf(rule.product_type_id, productTypes)}
            </MasterTableCell>

            <MasterTableCell>
              {nameOf(rule.packaging_type_id, packagingTypes)}
            </MasterTableCell>

            <MasterTableCell>
              {rule.applies_to_packaging ? "Packaging" : "General"}
            </MasterTableCell>

            <MasterTableCell align="center">
              <MasterStatusBadge active={rule.is_active} />
            </MasterTableCell>

            <MasterTableActions
              entity="rule"
              onEdit={() => handleEdit(rule)}
              onDelete={() => setRuleToDelete(rule)}
              isEditDisabled={isPending}
              isDeleting={isPending}
            >
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleToggleActive(rule)}
                disabled={isPending}
              >
                {rule.is_active ? "Deactivate" : "Activate"}
              </Button>
            </MasterTableActions>
          </MasterTableRow>
        ))}
      </MasterTable>

      <div className="flex items-center justify-between border-t pt-4 text-xs text-muted-foreground">
        <span>
          {activeRules.length} active{" "}
          {activeRules.length === 1 ? "rule" : "rules"}
        </span>

        <Button variant="outline" onClick={handleClose} disabled={isPending}>
          Close
        </Button>
      </div>

      <MasterConfirmDialog
        open={ruleToDelete !== null}
        title="Delete tray rule"
        description="Delete this tray rule? This cannot be undone."
        isPending={deleteTrayRule.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setRuleToDelete(null)}
      />
    </MasterSection>
  );
}
