import { useState } from "react";

import { ExpenseTypesTable } from "../components/ExpenseTypesTable";
import { ExpenseTypeModal } from "../components/ExpenseTypeModal";
import { useExpenseTypes } from "../queries/useExpenseTypes";

import { useCreateExpenseType } from "../mutations/useCreateExpenseType";
import { useUpdateExpenseType } from "../mutations/useUpdateExpenseType";
import { useDeleteExpenseType } from "../mutations/useDeleteExpenseType";

import type {
  ExpenseType,
  CreateExpenseTypeRequest,
} from "../types/expense-types.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";

export default function ExpenseTypesPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpenseTypeId, setEditingExpenseTypeId] = useState<
    number | null
  >(null);
  const [expenseTypeToDelete, setExpenseTypeToDelete] =
    useState<ExpenseType | null>(null);

  const {
    data: expenseTypes,
    isLoading,
    isError,
    isFetching,
    error,
    refetch,
  } = useExpenseTypes();

  const createExpenseType = useCreateExpenseType();
  const updateExpenseType = useUpdateExpenseType();
  const deleteExpenseType = useDeleteExpenseType();

  const expenseTypeList = expenseTypes ?? [];

  const editingExpenseType =
    expenseTypeList.find(
      (expenseType) => expenseType.id === editingExpenseTypeId,
    ) ?? null;

  // If the expense type being edited disappears (e.g. deleted elsewhere), close the
  // dialog instead of silently switching it to "Add" mode.
  const isModalVisible =
    isModalOpen &&
    (editingExpenseTypeId === null || editingExpenseType !== null);

  const isSubmitting =
    createExpenseType.isPending || updateExpenseType.isPending;

  const handleAdd = () => {
    setEditingExpenseTypeId(null);
    setIsModalOpen(true);
  };

  const handleEdit = (id: number) => {
    setEditingExpenseTypeId(id);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingExpenseTypeId(null);
  };

  const handleCloseModal = () => {
    if (isSubmitting) {
      return;
    }

    closeModal();
  };

  const handleSubmit = async (data: CreateExpenseTypeRequest) => {
    try {
      if (editingExpenseTypeId === null) {
        await createExpenseType.mutateAsync(data);
      } else {
        await updateExpenseType.mutateAsync({
          id: editingExpenseTypeId,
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
    setExpenseTypeToDelete(
      expenseTypeList.find((expenseType) => expenseType.id === id) ?? null,
    );
  };

  const handleConfirmDelete = async () => {
    if (!expenseTypeToDelete) {
      return;
    }

    try {
      await deleteExpenseType.mutateAsync(expenseTypeToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setExpenseTypeToDelete(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Expense Type"
        description="Manage expense types"
        // action={
        //   <Button onClick={handleAdd}>
        //     <Plus className="mr-2 size-4" />
        //     Add Expense Type
        //   </Button>
        // }
        action={
          <MasterAddButton label="Add Expense Type" onClick={handleAdd} />
        }
      />

      {/* {isLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading expense types...
        </div>
      ) : isError && !expenseTypes ? (
        <div className="space-y-3 p-6 text-center">
          <p className="text-destructive">
            {getApiErrorMessage(error, "Failed to load expense types.")}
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
        isError={isError && !expenseTypes}
        error={error}
        loadingMessage="Loading expense types..."
        errorMessage="Failed to load expense types."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <ExpenseTypesTable
          expenseTypes={expenseTypeList}
          onEdit={handleEdit}
          onDelete={handleDelete}
          isDeleting={deleteExpenseType.isPending}
        />
      </MasterPageState>

      <ExpenseTypeModal
        open={isModalVisible}
        expenseType={editingExpenseType}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={expenseTypeToDelete !== null}
        title="Delete expense type"
        description={`Delete "${expenseTypeToDelete?.name ?? ""}"? This cannot be undone. An expense type already used in route expenses cannot be deleted; mark it inactive instead.`}
        isPending={deleteExpenseType.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setExpenseTypeToDelete(null)}
      />
    </div>
  );
}
