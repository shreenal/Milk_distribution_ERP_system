import { useState } from "react";
import { Button } from "@/shared/components/ui/button";
import type {
  Distributor,
  DistributorProductLink,
} from "../types/distributors.types";

import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterDataSelector,
  MasterEmptyState,
  MasterFormFooter,
  MasterInlineForm,
  MasterSearch,
  MasterSection,
  MasterStatusBadge,
  MasterTable,
  MasterTableActions,
  MasterTableCell,
  MasterTableRow,
} from "../../shared/components";

import { useCreateProductLink } from "../mutations/useCreateProductLink";
import { useUpdateProductLink } from "../mutations/useUpdateProductLink";
import { useDeleteProductLink } from "../mutations/useDeleteProductLink";

interface DistributorProductLinksSectionProps {
  distributors: Distributor[];
  selectedDistributorId: number | null;
  onDistributorChange: (id: number | null) => void;
  productLinks: DistributorProductLink[];
  products: {
    id: number;
    name: string;
    code: string;
    is_active: boolean;
  }[];
}

export function DistributorProductLinksSection({
  distributors,
  selectedDistributorId,
  onDistributorChange,
  productLinks,
  products,
}: DistributorProductLinksSectionProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [productId, setProductId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [linkToDelete, setLinkToDelete] =
    useState<DistributorProductLink | null>(null);

  const createProductLink = useCreateProductLink();
  const updateProductLink = useUpdateProductLink();
  const deleteProductLink = useDeleteProductLink();

  const distributorLinks =
    selectedDistributorId === null
      ? []
      : productLinks.filter(
          (link) => link.distributor_id === selectedDistributorId,
        );

  const filteredDistributorLinks = distributorLinks.filter((link) => {
    const product = products.find((item) => item.id === link.product_id);

    const query = search.toLowerCase().trim();

    return (
      [product?.name, product?.code].some((value) =>
        (value ?? "").toLowerCase().includes(query),
      ) ?? false
    );
  });

  const linkedProductIds = new Set(
    distributorLinks.map((link) => link.product_id),
  );

  const availableProducts = products.filter(
    (product) => product.is_active && !linkedProductIds.has(product.id),
  );

  const handleCreate = async () => {
    if (selectedDistributorId === null || productId === null) {
      return;
    }

    try {
      await createProductLink.mutateAsync({
        distributor_id: selectedDistributorId,
        product_id: productId,
        is_active: true,
      });
    } catch {
      // The mutation hook already showed the error; keep the form open.
      return;
    }

    setProductId(null);
    setIsAdding(false);
  };

  const handleToggleActive = async (link: DistributorProductLink) => {
    try {
      await updateProductLink.mutateAsync({
        id: link.id,
        data: {
          is_active: !link.is_active,
        },
      });
    } catch {
      // Error toast is shown by the mutation hook.
    }
  };

  const handleConfirmDelete = async () => {
    if (!linkToDelete) {
      return;
    }

    try {
      await deleteProductLink.mutateAsync(linkToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setLinkToDelete(null);
    }
  };

  const handleDistributorChange = (id: number | null) => {
    onDistributorChange(id);

    setSearch("");
    setIsAdding(false);
    setProductId(null);
  };

  return (
    <MasterSection
      title="Product Links"
      description="Configure which products are sourced by each distributor."
      action={
        selectedDistributorId !== null && !isAdding ? (
          <MasterAddButton
            size="sm"
            label="Add Product"
            onClick={() => setIsAdding(true)}
          />
        ) : undefined
      }
    >
      <div className="space-y-6">
        <div className="space-y-4">
          <MasterDataSelector
            id="link-distributor"
            label="Distributor"
            placeholder="Select distributor"
            value={selectedDistributorId ?? undefined}
            onChange={(value) => handleDistributorChange(value ?? null)}
            options={distributors.filter(
              (distributor) => distributor.is_active,
            )}
            isLoading={false}
            getOptionLabel={(distributor) => distributor.name}
            getOptionValue={(distributor) => distributor.id}
          />

          {selectedDistributorId !== null && distributorLinks.length > 0 && (
            <MasterSearch
              value={search}
              onChange={setSearch}
              placeholder="Search linked products..."
            />
          )}
        </div>

        {selectedDistributorId === null ? (
          <MasterEmptyState description="Select a distributor to view its product links." />
        ) : (
          <>
            {/* Add product form */}
            {isAdding && (
              <MasterInlineForm
                title="Add Product Link"
                onClose={() => {
                  setIsAdding(false);
                  setProductId(null);
                }}
                disabled={createProductLink.isPending}
              >
                <MasterDataSelector
                  id="link-product"
                  label="Product"
                  placeholder="Select product"
                  value={productId ?? undefined}
                  onChange={(value) => setProductId(value ?? null)}
                  options={availableProducts}
                  isLoading={false}
                  getOptionLabel={(product) => product.name}
                  getOptionValue={(product) => product.id}
                />

                <MasterFormFooter
                  isSubmitting={createProductLink.isPending}
                  canSubmit={productId !== null}
                  submitLabel="Add Product"
                  pendingLabel="Adding..."
                  onCancel={() => {
                    setIsAdding(false);
                    setProductId(null);
                  }}
                  onSubmit={handleCreate}
                />
              </MasterInlineForm>
            )}

            {/* Linked products */}
            <MasterTable
              headers={[
                { label: "Product" },
                { label: "Status", align: "center" },
              ]}
              hasActions
              empty={filteredDistributorLinks.length === 0}
              emptyMessage={
                distributorLinks.length === 0
                  ? "No products linked to this distributor."
                  : "No products match your search."
              }
            >
              {filteredDistributorLinks.map((link) => {
                const product = products.find(
                  (item) => item.id === link.product_id,
                );

                return (
                  <MasterTableRow key={link.id}>
                    <MasterTableCell className="font-medium">
                      {product?.name ?? `Product #${link.product_id}`}
                    </MasterTableCell>

                    <MasterTableCell align="center">
                      <MasterStatusBadge active={link.is_active} />
                    </MasterTableCell>

                    <MasterTableActions
                      entity="product link"
                      name={product?.name}
                      onDelete={() => setLinkToDelete(link)}
                      isDeleting={deleteProductLink.isPending}
                    >
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleToggleActive(link)}
                        disabled={updateProductLink.isPending}
                      >
                        {link.is_active ? "Deactivate" : "Activate"}
                      </Button>
                    </MasterTableActions>
                  </MasterTableRow>
                );
              })}
            </MasterTable>
          </>
        )}
      </div>
      <MasterConfirmDialog
        open={linkToDelete !== null}
        title="Remove product link"
        description="Remove this product link? This cannot be undone."
        confirmLabel="Remove"
        isPending={deleteProductLink.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setLinkToDelete(null)}
      />
    </MasterSection>
  );
}
