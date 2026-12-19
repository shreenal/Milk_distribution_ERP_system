import { useState } from "react";
import { Button } from "@/shared/components/ui/button";
import { getApiErrorMessage } from "@/shared/api/error";

import { useProducts, useProductConfiguration } from "../queries/useProducts";
import { useDeleteProduct } from "../mutations/useDeleteProduct";

import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
  MasterSearch,
  MasterSection,
} from "../../shared/components";
import ProductsTable from "../components/ProductsTable";
import ProductModal from "../components/ProductModal";
import { ProductConfigurationView } from "../components/ProductConfigurationView";

import type { ProductWithRelations } from "../types/products.types";

export default function ProductsPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [configurationProductId, setConfigurationProductId] = useState<
    number | null
  >(null);
  const [productToDelete, setProductToDelete] =
    useState<ProductWithRelations | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const { data, isLoading, isError, isFetching, error, refetch } =
    useProducts({ page, pageSize, search });

  const {
    data: configuration,
    isLoading: isConfigurationLoading,
    error: configurationError,
  } = useProductConfiguration(configurationProductId);

  const deleteProduct = useDeleteProduct();

  // G4: paging and search are done on the server.
  const products = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingProductId(null);
  };

  const handleConfirmDelete = async () => {
    if (!productToDelete) {
      return;
    }

    try {
      await deleteProduct.mutateAsync(productToDelete.id);

      if (configurationProductId === productToDelete.id) {
        setConfigurationProductId(null);
      }
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setProductToDelete(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Products"
        description="Manage product catalog"
        action={
          <MasterAddButton
            label="Add Product"
            onClick={() => {
              setEditingProductId(null);
              setIsModalOpen(true);
            }}
          />
        }
      />

      <MasterSearch
        value={search}
        onChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        placeholder="Search products..."
      />
      <MasterPageState
        isLoading={isLoading}
        isError={isError && !data}
        error={error}
        loadingMessage="Loading products..."
        errorMessage="Failed to load products."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <ProductsTable
          products={products}
          onEdit={(id) => {
            setEditingProductId(id);
            setIsModalOpen(true);
          }}
          onViewConfiguration={setConfigurationProductId}
          onDelete={(id) =>
            setProductToDelete(
              products.find((product) => product.id === id) ?? null,
            )
          }
          isDeleting={deleteProduct.isPending}
        />
      </MasterPageState>

      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          Page {page} of {totalPages} ({total} products)
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </Button>
        </div>
      </div>

      {configurationProductId !== null && (
        <MasterSection
          title="Product Configuration"
          description={
            configuration
              ? `${configuration.name} (${configuration.code})`
              : undefined
          }
          action={
            <Button
              variant="outline"
              onClick={() => setConfigurationProductId(null)}
            >
              Close
            </Button>
          }
        >
          {isConfigurationLoading ? (
            <div className="p-6 text-center text-muted-foreground">
              Loading configuration...
            </div>
          ) : configurationError ? (
            <div className="p-6 text-center text-destructive">
              {getApiErrorMessage(
                configurationError,
                "Error loading product configuration",
              )}
            </div>
          ) : configuration ? (
            <ProductConfigurationView configuration={configuration} />
          ) : null}
        </MasterSection>
      )}

      <ProductModal
        isOpen={isModalOpen}
        onClose={closeModal}
        productId={editingProductId}
      />

      <MasterConfirmDialog
        open={productToDelete !== null}
        title="Delete product"
        description={`Delete "${productToDelete?.name ?? ""}"? This cannot be undone. A product that is linked to distributors, rates, orders or purchases cannot be deleted; mark it inactive instead.`}
        isPending={deleteProduct.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setProductToDelete(null)}
      />
    </div>
  );
}
