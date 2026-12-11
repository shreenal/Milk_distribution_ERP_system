import { useMemo, useState, type FormEvent } from "react";
import {
  MasterActiveField,
  MasterAddButton,
  MasterConfirmDialog,
  MasterDataSelector,
  MasterDatePicker,
  MasterEmptyState,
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
import { Input } from "@/shared/components/ui/input";

import type { Client, ClientProductRate } from "../types/client.types";

import type {
  Distributor,
  DistributorProductLink,
} from "@/features/masters/distributors/types/distributors.types";

import { useClientCategoriesByClient } from "../queries/useClientCategories";
import { useCreateClientProductRate } from "../mutations/useCreateClientProductRate";
import { useUpdateClientProductRate } from "../mutations/useUpdateClientProductRate";
import { useDeleteClientProductRate } from "../mutations/useDeleteClientProductRate";

interface ClientProductRatesSectionProps {
  clients: Client[];
  productLinks: DistributorProductLink[];
  productRates: ClientProductRate[];
  products: {
    id: number;
    code: string;
    is_active: boolean;
  }[];
  distributors: Distributor[];
}

/*
 * Rate validity is evaluated on Asia/Kolkata calendar dates, with effective_to
 * inclusive (ORDERS_BUSINESS_DECISION OD-9.1). Timestamps are never compared
 * directly and nothing depends on the browser timezone.
 */
const BUSINESS_TZ = "Asia/Kolkata";

const businessDate = (value: Date | string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TZ }).format(
    new Date(value),
  ); // YYYY-MM-DD

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-IN", {
    timeZone: BUSINESS_TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

type RateStatus = "Inactive" | "Future" | "Expired" | "Active";

function getRateStatus(rate: ClientProductRate): RateStatus {
  if (!rate.is_active) return "Inactive";

  const today = businessDate(new Date());

  if (businessDate(rate.effective_from) > today) return "Future";

  if (rate.effective_to && businessDate(rate.effective_to) < today) {
    return "Expired";
  }

  return "Active";
}

const RATE_PATTERN = /^\d{1,8}(\.\d{1,2})?$/;

interface RateFormValues {
  product_link_id: number;
  selling_rate: number;
  effective_from: string;
  effective_to: string | null;
  is_active: boolean;
}

export function ClientProductRatesSection({
  clients,
  productLinks,
  productRates,
  products,
  distributors,
}: ClientProductRatesSectionProps) {
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);

  const [isAdding, setIsAdding] = useState(false);
  const [editingRate, setEditingRate] = useState<ClientProductRate | null>(
    null,
  );
  const [rateToDelete, setRateToDelete] = useState<ClientProductRate | null>(
    null,
  );

  const createRate = useCreateClientProductRate();
  const updateRate = useUpdateClientProductRate();
  const deleteRate = useDeleteClientProductRate();

  const { data: clientCategories = [], isLoading: isCategoriesLoading } =
    useClientCategoriesByClient(selectedClientId);

  const selectedClient = clients.find(
    (client) => client.id === selectedClientId,
  );

  const clientRates = useMemo(
    () =>
      selectedClientId === null
        ? []
        : productRates.filter((rate) => rate.client_id === selectedClientId),
    [productRates, selectedClientId],
  );

  /*
   * Order resolution takes the product link from the client's category
   * supplier (ORDERS_BUSINESS_DECISION OD-8.2 / OD-9.1), so only active links
   * of those suppliers can carry a rate that is ever used for this client.
   */
  const clientProductLinks = useMemo(() => {
    const supplierIds = new Set(
      clientCategories.map((item) => item.supplier_distributor_id),
    );

    return productLinks.filter(
      (link) => link.is_active && supplierIds.has(link.distributor_id),
    );
  }, [productLinks, clientCategories]);

  const getProductCode = (productId: number) =>
    products.find((product) => product.id === productId)?.code ??
    `Product #${productId}`;

  const getDistributorName = (distributorId: number) =>
    distributors.find((distributor) => distributor.id === distributorId)
      ?.name ?? `Distributor #${distributorId}`;

  const getLink = (productLinkId: number) =>
    productLinks.find((link) => link.id === productLinkId);

  const getLinkLabel = (link: DistributorProductLink) =>
    `${getProductCode(link.product_id)} — ${getDistributorName(link.distributor_id)}`;

  // When editing, keep the rate's own link selectable even if it is no longer
  // one of the client's supplier links.
  const formLinks = useMemo(() => {
    if (!editingRate) return clientProductLinks;

    const own = productLinks.find(
      (link) => link.id === editingRate.product_link_id,
    );

    return own && !clientProductLinks.some((link) => link.id === own.id)
      ? [own, ...clientProductLinks]
      : clientProductLinks;
  }, [editingRate, clientProductLinks, productLinks]);

  const isSaving = createRate.isPending || updateRate.isPending;
  const isFormOpen = isAdding || editingRate !== null;

  const closeForm = () => {
    setIsAdding(false);
    setEditingRate(null);
  };

  const handleSubmit = async (values: RateFormValues) => {
    if (selectedClientId === null) {
      return;
    }

    try {
      if (editingRate) {
        // client and product link are fixed once a rate exists.
        await updateRate.mutateAsync({
          id: editingRate.id,
          data: {
            selling_rate: values.selling_rate,
            effective_from: values.effective_from,
            effective_to: values.effective_to,
            is_active: values.is_active,
          },
        });
      } else {
        await createRate.mutateAsync({
          client_id: selectedClientId,
          ...values,
        });
      }
    } catch {
      // The mutation hook already showed the error; keep the form open so the
      // user's input is not lost.
      return;
    }

    closeForm();
  };

  const handleConfirmDelete = async () => {
    if (!rateToDelete) {
      return;
    }

    try {
      await deleteRate.mutateAsync(rateToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setRateToDelete(null);
    }
  };

  return (
    <MasterSection
      title="Client Product Rates"
      description="Configure negotiated selling rates for products supplied to each client."
    >
      <div className="max-w-md">
        <MasterDataSelector<Client>
          label="Client"
          id="rate-client"
          placeholder="Select client"
          value={selectedClientId ?? undefined}
          onChange={(id) => {
            setSelectedClientId(id ?? null);
            closeForm();
          }}
          options={clients.filter((client) => client.is_active)}
          isLoading={false}
          getOptionLabel={(client) =>
            client.code ? `${client.code} — ${client.name}` : client.name
          }
          getOptionValue={(client) => client.id}
        />
      </div>

      {selectedClientId === null && (
        <MasterEmptyState description="Select a client to view and configure product rates." />
      )}

      {selectedClientId !== null && (
        <>
          <div className="flex items-center justify-between border-t pt-4">
            <div>
              <p className="font-medium">{selectedClient?.name}</p>

              <p className="text-sm text-muted-foreground">
                {clientRates.length} configured rate
                {clientRates.length === 1 ? "" : "s"}
              </p>
            </div>

            {!isFormOpen && (
              <MasterAddButton
                size="sm"
                label="Add Rate"
                onClick={() => setIsAdding(true)}
                disabled={
                  isCategoriesLoading || clientProductLinks.length === 0
                }
              />
            )}
          </div>

          {isFormOpen && (
            <RateForm
              key={editingRate?.id ?? "new"}
              rate={editingRate}
              links={formLinks}
              getLinkLabel={getLinkLabel}
              isSubmitting={isSaving}
              onSubmit={handleSubmit}
              onCancel={closeForm}
            />
          )}

          <MasterTable
            headers={[
              { label: "Product" },
              { label: "Distributor" },
              { label: "Selling Rate", align: "right" },
              { label: "Effective From" },
              { label: "Effective To" },
              { label: "Status", align: "center" },
            ]}
            hasActions
            empty={clientRates.length === 0}
            emptyMessage="No rates configured for this client."
          >
            {clientRates.map((rate) => {
              const link = getLink(rate.product_link_id);
              const status = getRateStatus(rate);

              return (
                <MasterTableRow key={rate.id}>
                  <MasterTableCell className="font-medium">
                    {link
                      ? getProductCode(link.product_id)
                      : `Link #${rate.product_link_id}`}
                  </MasterTableCell>

                  <MasterTableCell>
                    {link ? getDistributorName(link.distributor_id) : "—"}
                  </MasterTableCell>

                  <MasterTableCell align="right" className="font-mono">
                    ₹{Number(rate.selling_rate).toFixed(2)}
                  </MasterTableCell>

                  <MasterTableCell>
                    {formatDate(rate.effective_from)}
                  </MasterTableCell>

                  <MasterTableCell>
                    {rate.effective_to ? formatDate(rate.effective_to) : "—"}
                  </MasterTableCell>

                  <MasterTableCell align="center">
                    <MasterStatusBadge
                      active={status === "Active"}
                      label={status}
                    />
                  </MasterTableCell>

                  <MasterTableActions
                    entity="rate"
                    onEdit={() => {
                      setIsAdding(false);
                      setEditingRate(rate);
                    }}
                    onDelete={() => setRateToDelete(rate)}
                    isDeleting={deleteRate.isPending}
                  />
                </MasterTableRow>
              );
            })}
          </MasterTable>

          {!isCategoriesLoading && clientProductLinks.length === 0 && (
            <p className="text-xs text-muted-foreground">
              This client has no purchase category supplier with an active
              product link. Configure the client's purchase categories and make
              sure the supplier has product links before adding a rate.
            </p>
          )}
        </>
      )}

      <MasterConfirmDialog
        open={rateToDelete !== null}
        title="Delete client rate"
        description="Delete this client product rate? This cannot be undone. Orders for dates it covers will fall back to the distributor's rate."
        isPending={deleteRate.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setRateToDelete(null)}
      />
    </MasterSection>
  );
}

interface RateFormProps {
  rate: ClientProductRate | null;
  links: DistributorProductLink[];
  getLinkLabel: (link: DistributorProductLink) => string;
  isSubmitting: boolean;
  onSubmit: (values: RateFormValues) => Promise<void>;
  onCancel: () => void;
}

function RateForm({
  rate,
  links,
  getLinkLabel,
  isSubmitting,
  onSubmit,
  onCancel,
}: RateFormProps) {
  const isEditing = rate !== null;

  const [productLinkId, setProductLinkId] = useState<number | null>(
    rate?.product_link_id ?? null,
  );

  const [sellingRate, setSellingRate] = useState(rate?.selling_rate ?? "");

  const [effectiveFrom, setEffectiveFrom] = useState(
    rate ? businessDate(rate.effective_from) : "",
  );

  const [effectiveTo, setEffectiveTo] = useState(
    rate?.effective_to ? businessDate(rate.effective_to) : "",
  );

  const [isActive, setIsActive] = useState(rate?.is_active ?? true);

  const rateIsValid = RATE_PATTERN.test(sellingRate.trim());

  const rangeIsInvalid =
    !!effectiveFrom && !!effectiveTo && effectiveTo < effectiveFrom;

  const canSubmit =
    productLinkId !== null && rateIsValid && !!effectiveFrom && !rangeIsInvalid;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !canSubmit || productLinkId === null) {
      return;
    }

    await onSubmit({
      product_link_id: productLinkId,
      selling_rate: Number(sellingRate),
      effective_from: effectiveFrom,
      effective_to: effectiveTo || null,
      is_active: isActive,
    });
  };

  return (
    <MasterInlineForm
      title={isEditing ? "Edit Client Product Rate" : "Add Client Product Rate"}
      onClose={onCancel}
      disabled={isSubmitting}
      onSubmit={handleSubmit}
    >
      <MasterDataSelector
        id="rate-product"
        label="Product"
        placeholder="Select product"
        value={productLinkId ?? undefined}
        onChange={(value) => setProductLinkId(value ?? null)}
        options={links}
        isLoading={false}
        disabled={isEditing || isSubmitting}
        required
        getOptionLabel={getLinkLabel}
        getOptionValue={(link) => link.id}
      />

      <MasterField
        label="Selling Rate (₹)"
        htmlFor="rate-selling"
        required
        error={
          sellingRate !== "" && !rateIsValid
            ? "Enter a non-negative amount with at most 2 decimal places."
            : undefined
        }
      >
        <Input
          id="rate-selling"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          value={sellingRate}
          onChange={(event) => setSellingRate(event.target.value)}
          placeholder="Enter selling rate"
          disabled={isSubmitting}
        />
      </MasterField>

      <div className="grid grid-cols-2 gap-4">
        <MasterField label="Effective From" htmlFor="effective-from" required>
          <MasterDatePicker
            id="effective-from"
            value={effectiveFrom}
            onChange={setEffectiveFrom}
            ariaLabel="Select effective from date"
            disabled={isSubmitting}
          />
        </MasterField>

        <MasterField
          label="Effective To"
          htmlFor="effective-to"
          error={
            rangeIsInvalid
              ? "Effective To cannot be before Effective From."
              : undefined
          }
        >
          <MasterDatePicker
            id="effective-to"
            value={effectiveTo}
            onChange={setEffectiveTo}
            ariaLabel="Select effective to date"
            disabled={isSubmitting}
            disabledBefore={effectiveFrom || undefined}
          />
        </MasterField>
      </div>

      <MasterActiveField
        id="rate-active"
        checked={isActive}
        onCheckedChange={setIsActive}
        disabled={isSubmitting}
        description="Inactive rates are ignored when order prices are resolved."
      />

      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={canSubmit}
        submitLabel={isEditing ? "Update Rate" : "Add Rate"}
        onCancel={onCancel}
      />
    </MasterInlineForm>
  );
}
