import { BanksTable } from "../components/BanksTable";
import { BankModal } from "../components/BankModal";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";
import { useBanks } from "../queries/useBanks";
import { useCreateBank } from "../mutations/useCreateBank";
import { useUpdateBank } from "../mutations/useUpdateBank";
import { useDeleteBank } from "../mutations/useDeleteBank";

import type { Bank, CreateBankRequest } from "../types/banks.types";

export default function BanksPage() {
  const {
    data: banks,
    isLoading,
    isError,
    isFetching,
    error,
    refetch,
  } = useBanks();

  const createBank = useCreateBank();
  const updateBank = useUpdateBank();
  const deleteBank = useDeleteBank();

  const bankList = banks ?? [];
  const isSubmitting = createBank.isPending || updateBank.isPending;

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
  } = useMasterCrud<Bank, CreateBankRequest>({
    items: bankList,
    create: (data) => createBank.mutateAsync(data),
    update: (id, data) => updateBank.mutateAsync({ id, data }),
    remove: (id) => deleteBank.mutateAsync(id),
    isSubmitting,
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Banks"
        description="Manage bank master data."
        action={<MasterAddButton label="Add Bank" onClick={handleAdd} />}
      />

      <MasterPageState
        isLoading={isLoading}
        isError={isError && !banks}
        error={error}
        loadingMessage="Loading banks..."
        errorMessage="Failed to load banks."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <BanksTable
          banks={bankList}
          onEdit={handleEdit}
          onDelete={handleDelete}
          isDeleting={deleteBank.isPending}
        />
      </MasterPageState>
      <BankModal
        open={isModalVisible}
        bank={editingItem}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete bank"
        description={`Delete "${itemToDelete?.name ?? ""}"? This cannot be undone. A bank that already has cash deposits cannot be deleted; mark it inactive instead.`}
        isPending={deleteBank.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
