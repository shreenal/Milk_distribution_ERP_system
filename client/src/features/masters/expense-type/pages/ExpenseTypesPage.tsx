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
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";

export default function ExpenseTypesPage() {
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

  const isSubmitting =
    createExpenseType.isPending || updateExpenseType.isPending;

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
  } = useMasterCrud<ExpenseType, CreateExpenseTypeRequest>({
    items: expenseTypeList,
    create: (data) => createExpenseType.mutateAsync(data),
    update: (id, data) => updateExpenseType.mutateAsync({ id, data }),
    remove: (id) => deleteExpenseType.mutateAsync(id),
    isSubmitting,
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Expense Type"
        description="Manage expense types"
        action={
          <MasterAddButton label="Add Expense Type" onClick={handleAdd} />
        }
      />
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
        expenseType={editingItem}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete expense type"
        description={`Delete "${itemToDelete?.name ?? ""}"? This cannot be undone. An expense type already used in route expenses cannot be deleted; mark it inactive instead.`}
        isPending={deleteExpenseType.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
