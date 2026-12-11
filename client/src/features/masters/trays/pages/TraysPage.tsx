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

export default function TraysPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [configuringId, setConfiguringId] = useState<number | null>(null);
  const [trayToDelete, setTrayToDelete] = useState<TrayType | null>(null);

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

  const editingTray = trays.find((tray) => tray.id === editingId) ?? null;
  const configuringTray =
    trays.find((tray) => tray.id === configuringId) ?? null;

  // If the tray being edited disappears (e.g. deleted elsewhere), close the
  // dialog instead of silently switching it to "Add" mode.
  const isModalVisible =
    isModalOpen && (editingId === null || editingTray !== null);

  const isSubmitting = createTray.isPending || updateTray.isPending;

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
  };

  const handleSubmit = async (data: CreateTrayTypeInput) => {
    try {
      if (editingId === null) {
        await createTray.mutateAsync(data);
      } else {
        await updateTray.mutateAsync({ id: editingId, data });
      }
    } catch {
      // The mutation hook already showed the error; keep the modal open so
      // the user's input is not lost.
      return;
    }

    closeModal();
  };

  const handleConfirmDelete = async () => {
    if (!trayToDelete) {
      return;
    }

    try {
      await deleteTray.mutateAsync(trayToDelete.id);

      if (configuringId === trayToDelete.id) {
        setConfiguringId(null);
      }
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setTrayToDelete(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Trays"
        description="Manage tray master data."
        // action={
        //   <Button
        //     onClick={() => {
        //       setEditingId(null);
        //       setIsModalOpen(true);
        //     }}
        //   >
        //     <Plus className="mr-2 size-4" />
        //     Add Tray
        //   </Button>
        // }
        action={
          <MasterAddButton
            label="Add Tray"
            onClick={() => {
              setEditingId(null);
              setIsModalOpen(true);
            }}
          />
        }
      />

      {/* {isLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading tray types...
        </div>
      ) : isError && !data ? (
        <div className="space-y-3 p-6 text-center">
          <p className="text-destructive">
            {getApiErrorMessage(error, "Failed to load tray types.")}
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
        loadingMessage="Loading trays..."
        errorMessage="Failed to load trays."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <TraysTable
          trays={trays}
          onEdit={(id) => {
            setEditingId(id);
            setIsModalOpen(true);
          }}
          onConfigure={setConfiguringId}
          onDelete={(id) =>
            setTrayToDelete(trays.find((tray) => tray.id === id) ?? null)
          }
          isDeleting={deleteTray.isPending}
        />
      </MasterPageState>

      <TrayModal
        open={isModalVisible}
        tray={editingTray}
        brands={brands}
        isSubmitting={isSubmitting}
        onClose={() => {
          if (!isSubmitting) {
            closeModal();
          }
        }}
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
        open={trayToDelete !== null}
        title="Delete tray type"
        description={`Delete "${trayToDelete?.color ?? ""}"? This cannot be undone. A tray type used by tray rules or by historical orders and purchases cannot be deleted; mark it inactive instead.`}
        isPending={deleteTray.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setTrayToDelete(null)}
      />
    </div>
  );
}
