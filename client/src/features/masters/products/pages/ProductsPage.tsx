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

  const { data, isLoading, isError, isFetching, error, refetch } =
    useProducts();

  const {
    data: configuration,
    isLoading: isConfigurationLoading,
    error: configurationError,
  } = useProductConfiguration(configurationProductId);

  const deleteProduct = useDeleteProduct();

  const products = data ?? [];

  const filteredProducts = products.filter((product) => {
    const term = search.trim().toLowerCase();

    if (!term) {
      return true;
    }

    return [
      product.code,
      product.master_brand.name,
      product.master_product_group.name,
      product.master_product_type?.name,
      product.master_packaging_type?.name,
    ].some((value) => (value ?? "").toLowerCase().includes(term));
  });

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
        // action={
        //   <Button
        //     onClick={() => {
        //       setEditingProductId(null);
        //       setIsModalOpen(true);
        //     }}
        //   >
        //     <Plus className="mr-2 size-4" />
        //     Add Product
        //   </Button>
        //   }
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
        onChange={setSearch}
        placeholder="Search products..."
      />

      {/* {isLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading products...
        </div>
      ) : isError && !data ? (
        <div className="space-y-3 p-6 text-center">
          <p className="text-destructive">
            {getApiErrorMessage(error, "Failed to load products.")}
          </p>

          <Button
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            Retry
          </Button>
        </div>
      ) : ( */}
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
          products={filteredProducts}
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

      {configurationProductId !== null && (
        <MasterSection
          title="Product Configuration"
          description={configuration?.code}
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
        description={`Delete "${productToDelete?.code ?? ""}"? This cannot be undone. A product that is linked to distributors, rates, orders or purchases cannot be deleted; mark it inactive instead.`}
        isPending={deleteProduct.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setProductToDelete(null)}
      />
    </div>
  );
}
