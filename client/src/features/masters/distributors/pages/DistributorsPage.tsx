import { useState } from "react";

import { DistributorsTable } from "../components/DistributorsTable";
import { DistributorModal } from "../components/DistributorModal";
import { DistributorTransferRulesSection } from "../components/DistributorTransferRulesSection";
import { DistributorProductLinksSection } from "../components/DistributorProductLinksSection";
import { DistributorProductRatesSection } from "../components/DistributorProductRatesSection";

import { useDistributors } from "../queries/useDistributors";
import { useTransferRules } from "../queries/useTransferRules";
import { useDistributorProductLinks } from "../queries/useProductLinks";
import { useProductsActive } from "../../products/queries/useProducts";
import { useDistributorProductRates } from "../queries/useProductRates";

import { useCreateDistributor } from "../mutations/useCreateDistributor";
import { useUpdateDistributor } from "../mutations/useUpdateDistributor";
import { useDeleteDistributor } from "../mutations/useDeleteDistributor";

import type {
  CreateDistributorRequest,
  Distributor,
} from "../types/distributors.types";

import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
  MasterSearch,
} from "../../shared/components";

export default function DistributorsPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDistributorId, setEditingDistributorId] = useState<
    number | null
  >(null);
  const [distributorToDelete, setDistributorToDelete] =
    useState<Distributor | null>(null);
  const [selectedDistributorId, setSelectedDistributorId] = useState<
    number | null
  >(null);
  const [search, setSearch] = useState("");

  const {
    data: distributorsData,
    isLoading: isDistributorsLoading,
    isError: isDistributorsError,
    isFetching: isDistributorsFetching,
    error: distributorsError,
    refetch: refetchDistributors,
  } = useDistributors();

  const {
    data: transferRules = [],
    isLoading: isTransferRulesLoading,
    isError: isTransferRulesError,
  } = useTransferRules();

  const {
    data: productLinks = [],
    isLoading: isProductLinksLoading,
    isError: isProductLinksError,
  } = useDistributorProductLinks();

  const {
    data: products = [],
    isLoading: isProductsLoading,
    isError: isProductsError,
  } = useProductsActive();

  const {
    data: productRates = [],
    isLoading: isProductRatesLoading,
    isError: isProductRatesError,
  } = useDistributorProductRates();

  const createDistributor = useCreateDistributor();
  const updateDistributor = useUpdateDistributor(editingDistributorId);
  const deleteDistributor = useDeleteDistributor();

  const distributors = distributorsData ?? [];

  const editingDistributor =
    distributors.find(
      (distributor) => distributor.id === editingDistributorId,
    ) ?? null;

  // If the distributor being edited disappears (e.g. deleted elsewhere), close
  // the dialog instead of silently switching it to "Add" mode.
  const isModalVisible =
    isModalOpen &&
    (editingDistributorId === null || editingDistributor !== null);

  const isSubmitting =
    createDistributor.isPending || updateDistributor.isPending;

  const filteredDistributors = distributors.filter((distributor) => {
    const query = search.toLowerCase();

    return (
      distributor.name.toLowerCase().includes(query) ||
      (distributor.contact ?? "").toLowerCase().includes(query) ||
      (distributor.email ?? "").toLowerCase().includes(query)
    );
  });

  const handleOpenCreate = () => {
    setEditingDistributorId(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (id: number) => {
    setEditingDistributorId(id);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingDistributorId(null);
  };

  const handleCloseModal = () => {
    if (isSubmitting) {
      return;
    }

    closeModal();
  };

  const handleSubmit = async (data: CreateDistributorRequest) => {
    try {
      if (editingDistributorId === null) {
        await createDistributor.mutateAsync(data);
      } else {
        await updateDistributor.mutateAsync(data);
      }
    } catch {
      // The mutation hook already showed the error; keep the modal open so
      // the user's input is not lost.
      return;
    }

    closeModal();
  };

  const handleDelete = (id: number) => {
    setDistributorToDelete(
      distributors.find((distributor) => distributor.id === id) ?? null,
    );
  };

  const handleConfirmDelete = async () => {
    if (!distributorToDelete) {
      return;
    }

    try {
      await deleteDistributor.mutateAsync(distributorToDelete.id);

      if (selectedDistributorId === distributorToDelete.id) {
        setSelectedDistributorId(null);
      }
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setDistributorToDelete(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Distributors"
        description="Manage distributor master data."
        // action={
        //   <Button onClick={handleOpenCreate}>
        //     <Plus className="mr-2 size-4" />
        //     Add Distributor
        //   </Button>
        // }
        action={
          <MasterAddButton label="Add Distributor" onClick={handleOpenCreate} />
        }
      />

      <MasterSearch
        value={search}
        onChange={setSearch}
        placeholder="Search distributors..."
      />

      {/* {isDistributorsLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading distributors...
        </div>
      ) : isDistributorsError && !distributorsData ? (
        <div className="space-y-3 p-6 text-center">
          <p className="text-destructive">
            {getApiErrorMessage(
              distributorsError,
              "Failed to load distributors.",
            )}
          </p>

          <Button
            variant="outline"
            onClick={() => refetchDistributors()}
            disabled={isDistributorsFetching}
          >
            Retry
          </Button>
        </div>
      ) : ( */}
      <MasterPageState
        isLoading={isDistributorsLoading}
        isError={isDistributorsError && !distributorsData}
        error={distributorsError}
        loadingMessage="Loading distributors..."
        errorMessage="Failed to load distributors."
        onRetry={() => refetchDistributors()}
        isRetrying={isDistributorsFetching}
      >
        <DistributorsTable
          distributors={filteredDistributors}
          onEdit={handleOpenEdit}
          onDelete={handleDelete}
          isDeleting={deleteDistributor.isPending}
        />
      </MasterPageState>

      <DistributorTransferRulesSection
        rules={transferRules}
        distributors={distributors}
        isLoading={isTransferRulesLoading || isDistributorsLoading}
      />

      {isTransferRulesError && (
        <p className="text-sm text-destructive">
          Failed to load distributor transfer rules.
        </p>
      )}

      {isProductLinksLoading || isProductsLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading product links...
        </div>
      ) : isProductLinksError || isProductsError ? (
        <p className="text-sm text-destructive">
          Failed to load product links.
        </p>
      ) : (
        <DistributorProductLinksSection
          distributors={distributors}
          selectedDistributorId={selectedDistributorId}
          onDistributorChange={setSelectedDistributorId}
          productLinks={productLinks}
          products={products}
        />
      )}

      {selectedDistributorId !== null && (
        <>
          {isProductLinksLoading ||
          isProductsLoading ||
          isProductRatesLoading ? (
            <div className="p-6 text-center text-muted-foreground">
              Loading distributor product rates...
            </div>
          ) : isProductLinksError || isProductsError || isProductRatesError ? (
            <p className="text-sm text-destructive">
              Failed to load distributor product rates.
            </p>
          ) : (
            <DistributorProductRatesSection
              productLinks={productLinks.filter(
                (link) => link.distributor_id === selectedDistributorId,
              )}
              productRates={productRates}
              products={products}
            />
          )}
        </>
      )}

      <DistributorModal
        open={isModalVisible}
        distributor={editingDistributor}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={distributorToDelete !== null}
        title="Delete distributor"
        description={`Delete "${distributorToDelete?.name ?? ""}"? This cannot be undone. A distributor that is used by clients, product links, rules or purchases cannot be deleted; mark it inactive instead.`}
        isPending={deleteDistributor.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDistributorToDelete(null)}
      />
    </div>
  );
}
