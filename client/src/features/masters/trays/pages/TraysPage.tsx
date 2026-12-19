import { useState } from "react";
import { TraysTable } from "../components/TraysTable";
import { TrayModal } from "../components/TrayModal";
import { TrayProductRulesSection } from "../components/TrayProductRulesSection";
import { useTrays } from "../queries/useTrays";
import { useTrayRules } from "../queries/useTrayRules";
import { useCreateTray } from "../mutations/useCreateTray";
import { useUpdateTray } from "../mutations/useUpdateTray";
import { useDeleteTray } from "../mutations/useDeleteTray";

import { useBrandsActive } from "../../brands/queries/useBrands";
import { useProductGroups } from "../../product-groups/queries/useProductGroups";
import { useProductTypes } from "../../product-types/queries/useProductTypes";
import { usePackagingTypes } from "../../packaging-types/queries/usePackagingTypes";

import type { CreateTrayTypeInput, TrayType } from "../types/trays.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";

export default function TraysPage() {
  const [configuringId, setConfiguringId] = useState<number | null>(null);
  const { data, isLoading, isError, isFetching, error, refetch } = useTrays();

  // Needed only by the rule configuration section; a failure here must not
  // hide the tray list, so it is reported inside that section.
  const { data: brands = [] } = useBrandsActive();
  const { data: trayRules = [] } = useTrayRules();
  const { data: productGroups = [] } = useProductGroups();
  const { data: productTypes = [] } = useProductTypes();
  const { data: packagingTypes = [] } = usePackagingTypes();

  const createTray = useCreateTray();
  const updateTray = useUpdateTray();
  const deleteTray = useDeleteTray();

  const trays = data ?? [];

  const configuringTray =
    trays.find((tray) => tray.id === configuringId) ?? null;

  const isSubmitting = createTray.isPending || updateTray.isPending;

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
  } = useMasterCrud<TrayType, CreateTrayTypeInput>({
    items: trays,
    create: (data) => createTray.mutateAsync(data),
    update: (id, data) => updateTray.mutateAsync({ id, data }),
    remove: (id) => deleteTray.mutateAsync(id),
    isSubmitting,
    // The deleted tray's rule panel must close with it.
    onDeleted: (id) =>
      setConfiguringId((current) => (current === id ? null : current)),
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Trays"
        description="Manage tray master data."
        action={<MasterAddButton label="Add Tray" onClick={handleAdd} />}
      />

      <MasterPageState
        isLoading={isLoading}
        isError={isError && !data}
        error={error}
        loadingMessage="Loading trays..."
        errorMessage="Failed to load trays."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <TraysTable
          trays={trays}
          onEdit={handleEdit}
          onConfigure={setConfiguringId}
          onDelete={handleDelete}
          isDeleting={deleteTray.isPending}
        />
      </MasterPageState>

      <TrayModal
        open={isModalVisible}
        tray={editingItem}
        brands={brands}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      {configuringTray && (
        <TrayProductRulesSection
          key={configuringTray.id}
          tray={configuringTray}
          trayRules={trayRules}
          productGroups={productGroups}
          productTypes={productTypes}
          packagingTypes={packagingTypes}
          onClose={() => setConfiguringId(null)}
        />
      )}

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete tray type"
        description={`Delete "${itemToDelete?.color ?? ""}"? This cannot be undone. A tray type used by tray rules or by historical orders and purchases cannot be deleted; mark it inactive instead.`}
        isPending={deleteTray.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
