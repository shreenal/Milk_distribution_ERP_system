import { useMemo, useState } from "react";

import { ClientsTable } from "../components/ClientsTable";
import { ClientModal } from "../components/ClientModal";
import { ClientProductRatesSection } from "../components/ClientProductRatesSection";

import { useClients } from "../queries/useClients";

import { useCreateClient } from "../mutations/useCreateClient";
import { useUpdateClient } from "../mutations/useUpdateClient";
import { useDeleteClient } from "../mutations/useDeleteClient";

import { useClientProductRates } from "../queries/useClientProductRates";
import { useDistributorProductLinks } from "../../distributors/queries/useProductLinks";
import { useProductsActive } from "../../products/queries/useProducts";
import { useGroupsActive } from "../../groups/queries/useGroups";
import { useDistributorsActive } from "../../distributors/queries/useDistributors";

import type { Client, CreateClientRequest } from "../types/client.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
  MasterSearch,
} from "../../shared/components";
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";

export default function ClientsPage() {
  const [search, setSearch] = useState("");
  const [categoriesClientId, setCategoriesClientId] = useState<number | null>(
    null,
  );

  const {
    data: clients,
    isLoading,
    isError,
    isFetching,
    error,
    refetch,
  } = useClients();

  const {
    data: productRates = [],
    isLoading: isProductRatesLoading,
    isError: isProductRatesError,
  } = useClientProductRates();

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

  const { data: groups = [] } = useGroupsActive();
  const { data: distributors = [] } = useDistributorsActive();

  const createClient = useCreateClient();
  const updateClient = useUpdateClient();
  const deleteClient = useDeleteClient();

  const clientList = clients ?? [];

  const isSubmitting = createClient.isPending || updateClient.isPending;

  const filteredClients = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) {
      return clientList;
    }

    return clientList.filter((client) =>
      [
        client.code,
        client.name,
        client.shop_name,
        client.contact,
        client.delivery_group?.name,
        client.owner_distributor?.name,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    );
  }, [clientList, search]);

  // Clicking the same client again closes its categories panel.
  const handleCategories = (id: number) => {
    setCategoriesClientId((current) => (current === id ? null : id));
  };

  const {
    editingItem,
    isModalVisible,
    itemToDelete,
    handleAdd,
    handleEdit,
    handleSubmit,
    handleCloseModal,
    handleDelete,
    handleConfirmDelete,
    cancelDelete,
  } = useMasterCrud<Client, CreateClientRequest>({
    items: clientList,
    create: (data) => createClient.mutateAsync(data),
    update: (id, data) => updateClient.mutateAsync({ id, data }),
    remove: (id) => deleteClient.mutateAsync(id),
    isSubmitting,
    // The deleted client's categories panel must close with it.
    onDeleted: (id) =>
      setCategoriesClientId((current) => (current === id ? null : current)),
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Clients"
        description="Manage client master records."
        action={<MasterAddButton label="Add Client" onClick={handleAdd} />}
      />

      <MasterSearch
        value={search}
        onChange={setSearch}
        placeholder="Search clients..."
      />
      <MasterPageState
        isLoading={isLoading}
        isError={isError && !clients}
        error={error}
        loadingMessage="Loading clients..."
        errorMessage="Failed to load clients."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <ClientsTable
          clients={filteredClients}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onCategories={handleCategories}
          categoriesClientId={categoriesClientId}
          isDeleting={deleteClient.isPending}
        />
      </MasterPageState>

      {isProductRatesLoading || isProductLinksLoading || isProductsLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading client product rates...
        </div>
      ) : isProductRatesError || isProductLinksError || isProductsError ? (
        <p className="text-sm text-destructive">
          Failed to load client product rates.
        </p>
      ) : (
        <ClientProductRatesSection
          clients={clientList}
          productLinks={productLinks}
          productRates={productRates}
          products={products}
          distributors={distributors}
        />
      )}

      <ClientModal
        open={isModalVisible}
        client={editingItem}
        groups={groups}
        distributors={distributors}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete client"
        description={`Delete "${itemToDelete?.name ?? ""}"? This cannot be undone. A client that already has orders, collections or tray history cannot be deleted; mark it inactive instead.`}
        isPending={deleteClient.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
