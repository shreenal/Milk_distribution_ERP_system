import { useState } from "react";
import {
  MasterSection,
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterTableActions,
  MasterActiveField,
  MasterAddButton,
  MasterDataSelector,
  MasterDatePicker,
  MasterField,
  MasterFormFooter,
  MasterInlineForm,
  MasterStatusBadge,
  MasterConfirmDialog,
} from "../../shared/components";

import type { ProductLink } from "../types/products.types";
import { Input } from "@/shared/components/ui/input";
import {
  businessDate,
  formatDateForDisplay,
  isRateCurrent,
  isRateExpired,
  isValidRate,
} from "../helpers/configuration.helper";

import { useCreateClientProductRate } from "../mutations/useCreateClientProductRate";
import { useUpdateClientProductRate } from "../mutations/useUpdateClientProductRate";
import { useDeleteClientProductRate } from "../mutations/useDeleteClientProductRate";
import { useClients } from "../../clients/queries/useClients";

interface ProductRatesTableProps {
  productId: number;
  productLinks: ProductLink[];
}

export function ProductRatesTable({
  productId,
  productLinks,
}: ProductRatesTableProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingRateId, setEditingRateId] = useState<number | null>(null);

  const {
    data: clients = [],
    isLoading: isClientsLoading,
    isError: isClientsError,
  } = useClients();

  const [clientId, setClientId] = useState<number | null>(null);
  const [productLinkId, setProductLinkId] = useState<number | null>(null);
  const [sellingRate, setSellingRate] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [effectiveTo, setEffectiveTo] = useState("");
  const [isActive, setIsActive] = useState(true);

  const createClientProductRate = useCreateClientProductRate(productId);

  const updateClientProductRate = useUpdateClientProductRate(productId);

  const deleteClientProductRate = useDeleteClientProductRate(productId);

  const allClientRates = productLinks.flatMap((link) =>
    link.client_rates.map((rate) => ({
      ...rate,
      distributorName: link.distributor.name,
      link,
    })),
  );

  const [rateToDelete, setRateToDelete] = useState<
    (typeof allClientRates)[number] | null
  >(null);

  const isSaving =
    createClientProductRate.isPending || updateClientProductRate.isPending;

  const handleCreate = async () => {
    if (!clientId || !productLinkId || !sellingRate) {
      return;
    }

    try {
      await createClientProductRate.mutateAsync({
        client_id: clientId,
        product_link_id: productLinkId,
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

  const resetForm = () => {
    setIsAdding(false);
    setEditingRateId(null);
    setClientId(null);
    setProductLinkId(null);
    setSellingRate("");
    setEffectiveFrom("");
    setEffectiveTo("");
    setIsActive(true);
  };

  const handleEdit = (item: (typeof allClientRates)[number]) => {
    setEditingRateId(item.id);
    setClientId(item.master_client.id);
    setProductLinkId(item.link.id);
    setSellingRate(String(item.selling_rate));

    setEffectiveFrom(
      item.effective_from ? businessDate(item.effective_from) : "",
    );

    setEffectiveTo(item.effective_to ? businessDate(item.effective_to) : "");

    setIsActive(item.is_active);
    setIsAdding(true);
  };

  const handleUpdate = async () => {
    if (!editingRateId || !clientId || !productLinkId || !sellingRate) {
      return;
    }

    try {
      await updateClientProductRate.mutateAsync({
        id: editingRateId,
        data: {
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
      await deleteClientProductRate.mutateAsync(rateToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setRateToDelete(null);
    }
  };

  return (
    <MasterSection
      title="Client Product Rates"
      action={
        !isAdding ? (
          <MasterAddButton
            size="sm"
            label="Add Client Rate"
            onClick={() => setIsAdding(true)}
          />
        ) : undefined
      }
    >
      {isAdding && (
        <MasterInlineForm
          title={editingRateId ? "Edit Client Rate" : "Add Client Rate"}
          onClose={resetForm}
          disabled={isSaving}
        >
          <MasterDataSelector
            id="client-rate-link"
            label="Distributor"
            placeholder="Select distributor"
            value={productLinkId ?? undefined}
            onChange={(value) => setProductLinkId(value ?? null)}
            options={productLinks}
            isLoading={false}
            required
            getOptionLabel={(link) => link.distributor.name}
            getOptionValue={(link) => link.id}
            disabled={editingRateId !== null}
          />

          <MasterDataSelector
            id="client-rate-client"
            label="Client"
            placeholder="Select client"
            value={clientId ?? undefined}
            onChange={(value) => setClientId(value ?? null)}
            options={clients}
            isLoading={isClientsLoading}
            error={isClientsError ? "Failed to load clients." : undefined}
            required
            getOptionLabel={(client) => client.name}
            getOptionValue={(client) => client.id}
            disabled={editingRateId !== null}
          />

          <MasterField
            label="Selling Rate"
            htmlFor="client-rate-selling"
            required
          >
            <Input
              id="client-rate-selling"
              type="number"
              step="0.01"
              min="0"
              value={sellingRate}
              onChange={(event) => setSellingRate(event.target.value)}
              placeholder="Enter selling rate"
            />
          </MasterField>

          <div className="grid grid-cols-2 gap-4">
            <MasterField label="Effective From" htmlFor="client-rate-from">
              <MasterDatePicker
                id="client-rate-from"
                value={effectiveFrom}
                onChange={setEffectiveFrom}
                ariaLabel="Select effective from date"
              />
            </MasterField>

            <MasterField label="Effective To" htmlFor="client-rate-to">
              <MasterDatePicker
                id="client-rate-to"
                value={effectiveTo}
                onChange={setEffectiveTo}
                disabledBefore={effectiveFrom || undefined}
                ariaLabel="Select effective to date"
              />
            </MasterField>
          </div>

          <MasterActiveField
            id="client-rate-active"
            checked={isActive}
            onCheckedChange={setIsActive}
            description="Inactive client rates are excluded from active rate selection."
          />

          <MasterFormFooter
            isSubmitting={isSaving}
            canSubmit={
              !!clientId && !!productLinkId && isValidRate(sellingRate)
            }
            submitLabel={
              editingRateId ? "Update Client Rate" : "Add Client Rate"
            }
            onCancel={resetForm}
            onSubmit={editingRateId ? handleUpdate : handleCreate}
          />
        </MasterInlineForm>
      )}

      <MasterTable
        headers={[
          {
            label: "Distributor",
            align: "left",
          },
          {
            label: "Client",
            align: "left",
          },
          {
            label: "Rate (₹)",
            align: "right",
          },
          {
            label: "Effective",
            align: "left",
          },
          {
            label: "Status",
            align: "center",
          },
        ]}
        hasActions
        empty={allClientRates.length === 0}
        emptyMessage="No client rates configured."
      >
        {allClientRates.map((item) => {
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
              className={isExpired ? "opacity-50" : undefined}
            >
              <MasterTableCell>{item.distributorName}</MasterTableCell>

              <MasterTableCell>{item.master_client.name}</MasterTableCell>

              <MasterTableCell align="right" className="font-mono">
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
                entity="client rate"
                name={`${item.master_client.name} rate`}
                onEdit={() => handleEdit(item)}
                onDelete={() => setRateToDelete(item)}
                isDeleting={deleteClientProductRate.isPending}
              />
            </MasterTableRow>
          );
        })}
      </MasterTable>
      <MasterConfirmDialog
        open={rateToDelete !== null}
        title="Delete client rate"
        description="Delete this client rate? This cannot be undone."
        isPending={deleteClientProductRate.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setRateToDelete(null)}
      />
    </MasterSection>
  );
}
