import { Fragment, useState } from "react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import type {
  DistributorProductLink,
  DistributorProductRate,
} from "../types/distributors.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterDataSelector,
  MasterDatePicker,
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

import {
  businessDate,
  formatDateForDisplay,
  isValidRate,
} from "../../products/helpers/configuration.helper";
import { useCreateProductRate } from "../mutations/useCreateProductRate";
import { useUpdateProductRate } from "../mutations/useUpdateProductRate";
import { useDeleteProductRate } from "../mutations/useDeleteProductRate";

interface DistributorProductRatesSectionProps {
  productLinks: DistributorProductLink[];
  productRates: DistributorProductRate[];
  products: {
    id: number;
    code: string;
    is_active: boolean;
  }[];
}

export function DistributorProductRatesSection({
  productLinks,
  productRates,
  products,
}: DistributorProductRatesSectionProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [selectedProductLinkId, setSelectedProductLinkId] = useState<
    number | null
  >(null);

  const [purchaseRate, setPurchaseRate] = useState("");
  const [sellingRate, setSellingRate] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [effectiveTo, setEffectiveTo] = useState("");
  const [rateToDelete, setRateToDelete] =
    useState<DistributorProductRate | null>(null);

  const createProductRate = useCreateProductRate();
  const updateProductRate = useUpdateProductRate();
  const deleteProductRate = useDeleteProductRate();

  const [editingRateId, setEditingRateId] = useState<number | null>(null);

  const [editPurchaseRate, setEditPurchaseRate] = useState("");
  const [editSellingRate, setEditSellingRate] = useState("");
  const [editEffectiveFrom, setEditEffectiveFrom] = useState("");
  const [editEffectiveTo, setEditEffectiveTo] = useState("");

  const handleCreate = async () => {
    if (selectedProductLinkId === null || !purchaseRate || !sellingRate) {
      return;
    }

    try {
      await createProductRate.mutateAsync({
        product_link_id: selectedProductLinkId,
        purchase_rate: Number(purchaseRate),
        selling_rate: Number(sellingRate),
        effective_from: effectiveFrom || undefined,
        effective_to: effectiveTo || undefined,
        is_active: true,
      });
    } catch {
      // The mutation hook already showed the error; keep the form open.
      return;
    }

    resetForm();
  };

  const handleEdit = (rate: DistributorProductRate) => {
    setEditingRateId(rate.id);
    setEditPurchaseRate(String(rate.purchase_rate));
    setEditSellingRate(String(rate.selling_rate));
    setEditEffectiveFrom(businessDate(rate.effective_from));
    setEditEffectiveTo(
      rate.effective_to ? businessDate(rate.effective_to) : "",
    );
  };

  const handleUpdate = async () => {
    if (editingRateId === null) {
      return;
    }

    try {
      await updateProductRate.mutateAsync({
        id: editingRateId,
        data: {
          purchase_rate: Number(editPurchaseRate),
          selling_rate: Number(editSellingRate),
          effective_from: editEffectiveFrom || undefined,
          // null clears the end date (undefined would leave it unchanged).
          effective_to: editEffectiveTo || null,
        },
      });
    } catch {
      // The mutation hook already showed the error; keep the form open.
      return;
    }

    cancelEdit();
  };

  const cancelEdit = () => {
    setEditingRateId(null);
    setEditPurchaseRate("");
    setEditSellingRate("");
    setEditEffectiveFrom("");
    setEditEffectiveTo("");
  };

  const handleToggleActive = async (rate: DistributorProductRate) => {
    try {
      await updateProductRate.mutateAsync({
        id: rate.id,
        data: {
          is_active: !rate.is_active,
        },
      });
    } catch {
      // Error toast is shown by the mutation hook.
    }
  };

  const handleConfirmDelete = async () => {
    if (!rateToDelete) {
      return;
    }

    try {
      await deleteProductRate.mutateAsync(rateToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setRateToDelete(null);
    }
  };

  const resetForm = () => {
    setIsAdding(false);
    setSelectedProductLinkId(null);
    setPurchaseRate("");
    setSellingRate("");
    setEffectiveFrom("");
    setEffectiveTo("");
  };

  const getProductCode = (productId: number) => {
    return (
      products.find((product) => product.id === productId)?.code ??
      `Product #${productId}`
    );
  };

  const distributorProductLinkIds = new Set(
    productLinks.map((link) => link.id),
  );

  const distributorRates = productRates.filter((rate) =>
    distributorProductLinkIds.has(rate.product_link_id),
  );

  return (
    <MasterSection
      title="Distributor Product Rates"
      description="Configure purchase and selling rates for the selected distributor."
      action={
        !isAdding ? (
          <MasterAddButton
            size="sm"
            label="Add Rate"
            onClick={() => setIsAdding(true)}
            disabled={!productLinks.length}
          />
        ) : undefined
      }
    >
      {isAdding && (
        <MasterInlineForm
          title="Add Distributor Product Rate"
          onClose={resetForm}
          disabled={createProductRate.isPending}
        >
          <MasterDataSelector
            id="product-rate-product"
            label="Product"
            placeholder="Select product"
            value={selectedProductLinkId ?? undefined}
            onChange={(value) => setSelectedProductLinkId(value ?? null)}
            options={productLinks.filter((link) => link.is_active)}
            isLoading={false}
            required
            getOptionLabel={(link) => getProductCode(link.product_id)}
            getOptionValue={(link) => link.id}
          />

          <div className="grid grid-cols-2 gap-4">
            <MasterField label="Purchase Rate" htmlFor="purchase-rate" required>
              <Input
                id="purchase-rate"
                type="number"
                min="0"
                step="0.01"
                value={purchaseRate}
                onChange={(event) => setPurchaseRate(event.target.value)}
              />
            </MasterField>

            <MasterField label="Selling Rate" htmlFor="selling-rate" required>
              <Input
                id="selling-rate"
                type="number"
                min="0"
                step="0.01"
                value={sellingRate}
                onChange={(event) => setSellingRate(event.target.value)}
              />
            </MasterField>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <MasterField label="Effective From" htmlFor="effective-from">
              <MasterDatePicker
                id="effective-from"
                value={effectiveFrom}
                onChange={setEffectiveFrom}
                ariaLabel="Select effective from date"
              />
            </MasterField>

            <MasterField label="Effective To" htmlFor="effective-to">
              <MasterDatePicker
                id="effective-to"
                value={effectiveTo}
                onChange={setEffectiveTo}
                disabledBefore={editEffectiveFrom || undefined}
                ariaLabel="Select effective to date"
              />
            </MasterField>
          </div>

          <MasterFormFooter
            isSubmitting={createProductRate.isPending}
            canSubmit={
              selectedProductLinkId !== null && !!purchaseRate && !!sellingRate
            }
            submitLabel="Add Rate"
            pendingLabel="Adding..."
            onCancel={resetForm}
            onSubmit={handleCreate}
          />
        </MasterInlineForm>
      )}

      {distributorRates.length === 0 ? (
        <p className="text-sm italic text-muted-foreground">
          No distributor product rates configured.
        </p>
      ) : (
        <MasterTable
          headers={[
            { label: "Product" },
            { label: "Purchase Rate", align: "right" },
            { label: "Selling Rate", align: "right" },
            { label: "Effective From" },
            { label: "Effective To" },
            { label: "Status", align: "center" },
          ]}
          hasActions
          empty={distributorRates.length === 0}
          emptyMessage="No distributor product rates configured."
        >
          {distributorRates.map((rate) => {
            const link = productLinks.find(
              (item) => item.id === rate.product_link_id,
            );

            return (
              <Fragment key={rate.id}>
                <MasterTableRow>
                  <MasterTableCell className="font-medium">
                    {link
                      ? getProductCode(link.product_id)
                      : `Link #${rate.product_link_id}`}
                  </MasterTableCell>

                  <MasterTableCell align="right" className="font-mono">
                    ₹{Number(rate.purchase_rate).toFixed(2)}
                  </MasterTableCell>

                  <MasterTableCell align="right" className="font-mono">
                    ₹{Number(rate.selling_rate).toFixed(2)}
                  </MasterTableCell>

                  <MasterTableCell>
                    {formatDateForDisplay(rate.effective_from)}
                  </MasterTableCell>

                  <MasterTableCell>
                    {rate.effective_to
                      ? formatDateForDisplay(rate.effective_to)
                      : "—"}
                  </MasterTableCell>

                  <MasterTableCell align="center">
                    <MasterStatusBadge active={rate.is_active} />
                  </MasterTableCell>

                  <MasterTableActions
                    entity="rate"
                    name={`${link ? getProductCode(link.product_id) : `link #${rate.product_link_id}`} rate`}
                    onEdit={() => handleEdit(rate)}
                    onDelete={() => setRateToDelete(rate)}
                    isEditDisabled={editingRateId !== null}
                    isDeleting={deleteProductRate.isPending}
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleActive(rate)}
                      disabled={updateProductRate.isPending}
                    >
                      {rate.is_active ? "Deactivate" : "Activate"}
                    </Button>
                  </MasterTableActions>
                </MasterTableRow>

                {editingRateId === rate.id && (
                  <MasterTableRow>
                    <MasterTableCell colSpan={7} className="bg-muted/20">
                      <MasterInlineForm
                        title="Edit Distributor Product Rate"
                        onClose={cancelEdit}
                        disabled={updateProductRate.isPending}
                      >
                        <div className="grid grid-cols-2 gap-4">
                          <MasterField
                            label="Purchase Rate"
                            htmlFor={`edit-purchase-rate-${rate.id}`}
                            required
                          >
                            <Input
                              id={`edit-purchase-rate-${rate.id}`}
                              type="number"
                              min="0"
                              step="0.01"
                              value={editPurchaseRate}
                              onChange={(event) =>
                                setEditPurchaseRate(event.target.value)
                              }
                            />
                          </MasterField>

                          <MasterField
                            label="Selling Rate"
                            htmlFor={`edit-selling-rate-${rate.id}`}
                            required
                          >
                            <Input
                              id={`edit-selling-rate-${rate.id}`}
                              type="number"
                              min="0"
                              step="0.01"
                              value={editSellingRate}
                              onChange={(event) =>
                                setEditSellingRate(event.target.value)
                              }
                            />
                          </MasterField>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <MasterField
                            label="Effective From"
                            htmlFor={`edit-effective-from-${rate.id}`}
                          >
                            <MasterDatePicker
                              id={`edit-effective-from-${rate.id}`}
                              value={editEffectiveFrom}
                              onChange={setEditEffectiveFrom}
                              ariaLabel="Select effective from date"
                            />
                          </MasterField>

                          <MasterField
                            label="Effective To"
                            htmlFor={`edit-effective-to-${rate.id}`}
                          >
                            <MasterDatePicker
                              id={`edit-effective-to-${rate.id}`}
                              value={editEffectiveTo}
                              onChange={setEditEffectiveTo}
                              ariaLabel="Select effective to date"
                            />
                          </MasterField>
                        </div>

                        <MasterFormFooter
                          isSubmitting={updateProductRate.isPending}
                          canSubmit={
                            isValidRate(editPurchaseRate) &&
                            isValidRate(editSellingRate)
                          }
                          submitLabel="Save Changes"
                          onCancel={cancelEdit}
                          onSubmit={handleUpdate}
                        />
                      </MasterInlineForm>
                    </MasterTableCell>
                  </MasterTableRow>
                )}
              </Fragment>
            );
          })}
        </MasterTable>
      )}
      <MasterConfirmDialog
        open={rateToDelete !== null}
        title="Delete distributor product rate"
        description="Delete this distributor product rate? This cannot be undone."
        isPending={deleteProductRate.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setRateToDelete(null)}
      />
    </MasterSection>
  );
}
