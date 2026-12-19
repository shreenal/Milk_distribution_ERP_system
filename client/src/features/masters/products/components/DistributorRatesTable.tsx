import { Input } from "@/shared/components/ui/input";
import type { ProductLink } from "../types/products.types";

import { useDeleteDistributorProductRate } from "../mutations/useDeleteDistributorProductRate";
import {
  MasterActiveField,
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
  isRateCurrent,
  isRateExpired,
  isValidRate,
} from "../helpers/configuration.helper";

import { useCreateDistributorProductRate } from "../mutations/useCreateDistributorProductRate";
import { useUpdateDistributorProductRate } from "../mutations/useUpdateDistributorProductRate";
import { useState } from "react";

interface DistributorRatesTableProps {
  productId: number;
  productLinks: ProductLink[];
}

export default function DistributorRatesTable({
  productId,
  productLinks,
}: DistributorRatesTableProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingRateId, setEditingRateId] = useState<number | null>(null);

  const [productLinkId, setProductLinkId] = useState<number | null>(null);

  const [purchaseRate, setPurchaseRate] = useState("");
  const [sellingRate, setSellingRate] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [effectiveTo, setEffectiveTo] = useState("");
  const [isActive, setIsActive] = useState(true);

  const createDistributorProductRate =
    useCreateDistributorProductRate(productId);

  const updateDistributorProductRate =
    useUpdateDistributorProductRate(productId);
  const deleteDistributorProductRate =
    useDeleteDistributorProductRate(productId);

  const allDistributorRates = productLinks.flatMap((link) =>
    link.distributor_rates.map((rate) => ({
      ...rate,
      distributorName: link.distributor.name,
      link,
    })),
  );

  const [rateToDelete, setRateToDelete] = useState<
    (typeof allDistributorRates)[number] | null
  >(null);

  const isSaving =
    createDistributorProductRate.isPending ||
    updateDistributorProductRate.isPending;

  const resetForm = () => {
    setIsAdding(false);
    setEditingRateId(null);
    setProductLinkId(null);
    setPurchaseRate("");
    setSellingRate("");
    setEffectiveFrom("");
    setEffectiveTo("");
    setIsActive(true);
  };

  const handleCreate = async () => {
    if (!productLinkId || !purchaseRate || !sellingRate) {
      return;
    }

    try {
      await createDistributorProductRate.mutateAsync({
        product_link_id: productLinkId,
        purchase_rate: Number(purchaseRate),
        selling_rate: Number(sellingRate),
        effective_from: effectiveFrom || undefined,
        effective_to: effectiveTo || undefined,
        is_active: isActive,
      });
    } catch {
      // The mutation hook already showed the error; keep the form open.
      return;
    }

    resetForm();
  };

  const handleEdit = (item: (typeof allDistributorRates)[number]) => {
    setEditingRateId(item.id);
    setProductLinkId(item.link.id);
    setPurchaseRate(String(item.purchase_rate));
    setSellingRate(String(item.selling_rate));
    setEffectiveFrom(
      item.effective_from ? businessDate(item.effective_from) : "",
    );
    setEffectiveTo(item.effective_to ? businessDate(item.effective_to) : "");
    setIsActive(item.is_active);
    setIsAdding(true);
  };

  const handleUpdate = async () => {
    if (!editingRateId || !productLinkId || !purchaseRate || !sellingRate) {
      return;
    }

    try {
      await updateDistributorProductRate.mutateAsync({
        id: editingRateId,
        data: {
          purchase_rate: Number(purchaseRate),
          selling_rate: Number(sellingRate),
          effective_from: effectiveFrom || undefined,
          // null clears the end date (undefined would leave it unchanged).
          effective_to: effectiveTo || null,
          is_active: isActive,
        },
      });
    } catch {
      // The mutation hook already showed the error; keep the form open.
      return;
    }

    resetForm();
  };

  const handleConfirmDelete = async () => {
    if (!rateToDelete) {
      return;
    }

    try {
      await deleteDistributorProductRate.mutateAsync(rateToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setRateToDelete(null);
    }
  };

  return (
    <MasterSection
      title="Distributor Product Rates"
      action={
        <MasterAddButton
          size="sm"
          label="Add Distributor Rate"
          onClick={() => {
            resetForm();
            setIsAdding(true);
          }}
        />
      }
    >
      {isAdding && (
        <MasterInlineForm
          title={
            editingRateId ? "Edit Distributor Rate" : "Add Distributor Rate"
          }
          onClose={resetForm}
          disabled={isSaving}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <MasterDataSelector
              id="dist-rate-link"
              label="Distributor"
              disabled={editingRateId !== null} // a rate never moves to another link
              placeholder="Select distributor"
              value={productLinkId ?? undefined}
              onChange={(value) => setProductLinkId(value ?? null)}
              options={productLinks}
              isLoading={false}
              required
              getOptionLabel={(link) => link.distributor.name}
              getOptionValue={(link) => link.id}
            />

            <MasterField
              label="Purchase Rate"
              htmlFor="dist-rate-purchase"
              required
            >
              <Input
                id="dist-rate-purchase"
                type="number"
                min="0"
                step="0.01"
                value={purchaseRate}
                onChange={(event) => setPurchaseRate(event.target.value)}
                placeholder="Enter purchase rate"
              />
            </MasterField>

            <MasterField
              label="Selling Rate"
              htmlFor="dist-rate-selling"
              required
            >
              <Input
                id="dist-rate-selling"
                type="number"
                min="0"
                step="0.01"
                value={sellingRate}
                onChange={(event) => setSellingRate(event.target.value)}
                placeholder="Enter selling rate"
              />
            </MasterField>

            <MasterField label="Effective From" htmlFor="dist-rate-from">
              <MasterDatePicker
                id="dist-rate-from"
                value={effectiveFrom}
                onChange={setEffectiveFrom}
                ariaLabel="Select effective from date"
              />
            </MasterField>

            <MasterField label="Effective To" htmlFor="dist-rate-to">
              <MasterDatePicker
                id="dist-rate-to"
                value={effectiveTo}
                onChange={setEffectiveTo}
                disabledBefore={effectiveFrom || undefined}
                ariaLabel="Select effective to date"
              />
            </MasterField>
          </div>

          <MasterActiveField
            id="dist-rate-active"
            checked={isActive}
            onCheckedChange={setIsActive}
            description="Inactive distributor rates are excluded from active rate selection."
          />

          <MasterFormFooter
            isSubmitting={isSaving}
            canSubmit={
              !!productLinkId &&
              isValidRate(purchaseRate) &&
              isValidRate(sellingRate)
            }
            submitLabel={editingRateId ? "Update Rate" : "Add Rate"}
            onCancel={resetForm}
            onSubmit={editingRateId ? handleUpdate : handleCreate}
          />
        </MasterInlineForm>
      )}

      <MasterTable
        headers={[
          {
            label: "Distributor",
          },
          {
            label: "Purchase Rate",
          },
          {
            label: "Selling Rate",
          },
          {
            label: "Effective",
          },
          {
            label: "Status",
            align: "center",
          },
        ]}
        hasActions
        empty={allDistributorRates.length === 0}
        emptyMessage="No distributor rates configured."
      >
        {allDistributorRates.map((item) => {
          const isCurrent = isRateCurrent(
            item.effective_from,
            item.effective_to,
          );

          const isExpired = isRateExpired(item.effective_to);
           const statusLabel = !item.is_active
            ? "Inactive"
            : isCurrent
              ? "Current"
              : isExpired
                ? "Expired"
                : "Future";

          return (
            <MasterTableRow
              key={item.id}
              className={isExpired ? "opacity-50" : ""}
            >
              <MasterTableCell className="font-medium">
                {item.distributorName}
              </MasterTableCell>

              <MasterTableCell className="font-mono">
                ₹{Number(item.purchase_rate).toFixed(2)}
              </MasterTableCell>

              <MasterTableCell className="font-mono">
                ₹{Number(item.selling_rate).toFixed(2)}
              </MasterTableCell>

              <MasterTableCell className="text-xs text-muted-foreground">
                {formatDateForDisplay(item.effective_from)} to{" "}
                {item.effective_to
                  ? formatDateForDisplay(item.effective_to)
                  : "—"}
              </MasterTableCell>

              <MasterTableCell align="center">
                <MasterStatusBadge
                  active={item.is_active && isCurrent}
                  label={statusLabel}
                />
              </MasterTableCell>

              <MasterTableActions
                entity="rate"
                name={`${item.distributorName} rate`}
                onEdit={() => handleEdit(item)}
                onDelete={() => setRateToDelete(item)}
                isDeleting={deleteDistributorProductRate.isPending}
              />
            </MasterTableRow>
          );
        })}
      </MasterTable>
      <MasterConfirmDialog
        open={rateToDelete !== null}
        title="Delete distributor rate"
        description="Delete this distributor rate? This cannot be undone."
        isPending={deleteDistributorProductRate.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setRateToDelete(null)}
      />
    </MasterSection>
  );
}
