import { useState } from "react";

import { BanksTable } from "../components/BanksTable";
import { BankModal } from "../components/BankModal";
// import { Plus } from "lucide-react";

// import { Button } from "@/shared/components/ui/button";
// import { MasterPageHeader } from "../../shared/components/MasterPageHeader";
// import { MasterConfirmDialog } from "../../shared/components/MasterConfirmDialog";
// import { getApiErrorMessage } from "@/shared/api/error";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";
import { useBanks } from "../queries/useBanks";

import { useCreateBank } from "../mutations/useCreateBank";
import { useUpdateBank } from "../mutations/useUpdateBank";
import { useDeleteBank } from "../mutations/useDeleteBank";

import type { Bank, CreateBankRequest } from "../types/banks.types";

export default function BanksPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBankId, setEditingBankId] = useState<number | null>(null);
  const [bankToDelete, setBankToDelete] = useState<Bank | null>(null);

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

  const editingBank =
    bankList.find((bank) => bank.id === editingBankId) ?? null;

  // If the bank being edited disappears (e.g. deleted elsewhere), close the
  // dialog instead of silently switching it to "Add" mode.
  const isModalVisible =
    isModalOpen && (editingBankId === null || editingBank !== null);

  const isSubmitting = createBank.isPending || updateBank.isPending;

  const handleAdd = () => {
    setEditingBankId(null);
    setIsModalOpen(true);
  };

  const handleEdit = (id: number) => {
    setEditingBankId(id);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingBankId(null);
  };

  const handleCloseModal = () => {
    if (isSubmitting) {
      return;
    }

    closeModal();
  };

  const handleSubmit = async (data: CreateBankRequest) => {
    try {
      if (editingBankId === null) {
        await createBank.mutateAsync(data);
      } else {
        await updateBank.mutateAsync({
          id: editingBankId,
          data,
        });
      }
    } catch {
      // The mutation hook already showed the error; keep the modal open so
      // the user's input is not lost.
      return;
    }

    closeModal();
  };

  const handleDelete = (id: number) => {
    setBankToDelete(bankList.find((bank) => bank.id === id) ?? null);
  };

  const handleConfirmDelete = async () => {
    if (!bankToDelete) {
      return;
    }

    try {
      await deleteBank.mutateAsync(bankToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setBankToDelete(null);
    }
  };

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
        bank={editingBank}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={bankToDelete !== null}
        title="Delete bank"
        description={`Delete "${bankToDelete?.name ?? ""}"? This cannot be undone. A bank that already has cash deposits cannot be deleted; mark it inactive instead.`}
        isPending={deleteBank.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setBankToDelete(null)}
      />
    </div>
  );
}
