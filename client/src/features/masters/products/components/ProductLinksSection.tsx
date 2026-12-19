import { Fragment, useState } from "react";
import { Button } from "@/shared/components/ui/button";
import { MasterSection } from "../../shared/components/MasterSection";
import type { ProductLink } from "../types/products.types";
import { useCreateProductLink } from "../mutations/useCreateProductLink";
import { useUpdateProductLink } from "../mutations/useUpdateProductLink";
import { useDeleteProductLink } from "../mutations/useDeleteProductLink";
import { useDistributorsActive } from "../../distributors/queries/useDistributors";
import {
  MasterAddButton,
  MasterInlineForm,
  MasterDataSelector,
  MasterFormFooter,
  MasterTable,
  MasterTableRow,
  MasterTableCell,
  MasterStatusBadge,
  MasterTableActions,
  MasterConfirmDialog,
} from "../../shared/components";

interface ProductLinksSectionProps {
  productId: number;
  productLinks: ProductLink[];
}

export function ProductLinksSection({
  productId,
  productLinks,
}: ProductLinksSectionProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingLinkId, setEditingLinkId] = useState<number | null>(null);
  const [distributorId, setDistributorId] = useState<number | null>(null);
  const [linkToDelete, setLinkToDelete] = useState<ProductLink | null>(null);
  const {
    data: distributors = [],
    isLoading: isDistributorsLoading,
    isError: isDistributorsError,
  } = useDistributorsActive();

    // Backend: one link per (distributor, product). Re-adding an inactive link
  // reactivates it (F-11); only active links block the selector.
  const linkedDistributorIds = new Set(
    productLinks.filter((l) => l.is_active).map((l) => l.distributor_id),
  );
  const availableDistributors = distributors.filter(
    (d) => !linkedDistributorIds.has(d.id),
  );
  const createProductLink = useCreateProductLink(productId);
  const updateProductLink = useUpdateProductLink(productId);
  const deleteProductLink = useDeleteProductLink(productId);

  const handleCreate = async () => {
    if (!distributorId) {
      return;
    }

    try {
      await createProductLink.mutateAsync({
        product_id: productId,
        distributor_id: distributorId,
        is_active: true,
      });
    } catch {
      // The mutation hook already showed the error; keep the form open.
      return;
    }

    setDistributorId(null);
    setIsAdding(false);
  };

  const handleToggleActive = async (link: ProductLink) => {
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

  return (
    <MasterSection
      title={`Distributor Configuration (${productLinks.length})`}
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
      {isAdding && (
        <MasterInlineForm
          title="Add Distributor"
          onClose={() => {
            setIsAdding(false);
            setDistributorId(null);
          }}
          disabled={createProductLink.isPending}
        >
          <MasterDataSelector
            id="product-link-distributor"
            label="Distributor"
            placeholder="Select distributor"
            value={distributorId ?? undefined}
            onChange={(value) => setDistributorId(value ?? null)}
            options={availableDistributors}
            isLoading={isDistributorsLoading}
            error={
              isDistributorsError ? "Failed to load distributors." : undefined
            }
            getOptionLabel={(distributor) => distributor.name}
            getOptionValue={(distributor) => distributor.id}
          />

          <MasterFormFooter
            isSubmitting={createProductLink.isPending}
            canSubmit={distributorId !== null}
            submitLabel="Add Distributor"
            pendingLabel="Adding..."
            onCancel={() => {
              setIsAdding(false);
              setDistributorId(null);
            }}
            onSubmit={handleCreate}
          />
        </MasterInlineForm>
      )}

      <MasterTable
        headers={[
          { label: "Distributor" },
          { label: "Contact" },
          { label: "Status", align: "center" },
        ]}
        hasActions
        empty={productLinks.length === 0}
        emptyMessage="No distributors configured for this product."
      >
        {productLinks.map((link) => (
          <Fragment key={link.id}>
            <MasterTableRow>
              <MasterTableCell className="font-medium">
                {link.distributor.name}
              </MasterTableCell>

              <MasterTableCell>
                {link.distributor.contact ?? "—"}
              </MasterTableCell>

              <MasterTableCell align="center">
                <MasterStatusBadge active={link.is_active} />
              </MasterTableCell>

              <MasterTableActions
                entity="distributor"
                name={link.distributor.name}
                onEdit={() =>
                  setEditingLinkId(editingLinkId === link.id ? null : link.id)
                }
                onDelete={() => setLinkToDelete(link)}
                isDeleting={deleteProductLink.isPending}
              />
            </MasterTableRow>

            {editingLinkId === link.id && (
              <MasterTableRow>
                <MasterTableCell colSpan={4} className="bg-muted/20">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleToggleActive(link)}
                    disabled={updateProductLink.isPending}
                  >
                    {link.is_active ? "Deactivate" : "Activate"}
                  </Button>
                </MasterTableCell>
              </MasterTableRow>
            )}
          </Fragment>
        ))}
      </MasterTable>

      <MasterConfirmDialog
        open={linkToDelete !== null}
        title="Remove distributor"
        description="Remove this distributor from the product? This cannot be undone."
        confirmLabel="Remove"
        isPending={deleteProductLink.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setLinkToDelete(null)}
      />
    </MasterSection>
  );
}
