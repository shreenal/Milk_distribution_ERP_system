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

export default function ClientsPage() {
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClientId, setEditingClientId] = useState<number | null>(null);
  const [clientToDelete, setClientToDelete] = useState<Client | null>(null);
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

  const editingClient =
    clientList.find((client) => client.id === editingClientId) ?? null;

  // If the client being edited disappears (e.g. deleted elsewhere), close the
  // dialog instead of silently switching it to "Add" mode.
  const isModalVisible =
    isModalOpen && (editingClientId === null || editingClient !== null);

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

  const handleAdd = () => {
    setEditingClientId(null);
    setIsModalOpen(true);
  };

  const handleEdit = (id: number) => {
    setEditingClientId(id);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingClientId(null);
  };

  const handleCloseModal = () => {
    if (isSubmitting) {
      return;
    }

    closeModal();
  };

  const handleSubmit = async (data: CreateClientRequest) => {
    try {
      if (editingClientId === null) {
        await createClient.mutateAsync(data);
      } else {
        await updateClient.mutateAsync({ id: editingClientId, data });
      }
    } catch {
      // The mutation hook already showed the error; keep the modal open so
      // the user's input is not lost.
      return;
    }

    closeModal();
  };

  // Clicking the same client again closes its categories panel.
  const handleCategories = (id: number) => {
    setCategoriesClientId((current) => (current === id ? null : id));
  };

  const handleDelete = (id: number) => {
    setClientToDelete(clientList.find((client) => client.id === id) ?? null);
  };

  const handleConfirmDelete = async () => {
    if (!clientToDelete) {
      return;
    }

    try {
      await deleteClient.mutateAsync(clientToDelete.id);

      if (categoriesClientId === clientToDelete.id) {
        setCategoriesClientId(null);
      }
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setClientToDelete(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Clients"
        description="Manage client master records."
        // action={
        //   <Button onClick={handleAdd}>
        //     <Plus className="mr-2 size-4" />
        //     Add Client
        //   </Button>
        // }
        action={<MasterAddButton label="Add Client" onClick={handleAdd} />}
      />

      <MasterSearch
        value={search}
        onChange={setSearch}
        placeholder="Search clients..."
      />

      {/* {isLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading clients...
        </div>
      ) : isError && !clients ? (
        <div className="space-y-3 p-6 text-center">
          <p className="text-destructive">
            {getApiErrorMessage(error, "Failed to load clients.")}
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
        client={editingClient}
        groups={groups}
        distributors={distributors}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={clientToDelete !== null}
        title="Delete client"
        description={`Delete "${clientToDelete?.name ?? ""}"? This cannot be undone. A client that already has orders, collections or tray history cannot be deleted; mark it inactive instead.`}
        isPending={deleteClient.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setClientToDelete(null)}
      />
    </div>
  );
}
