import { EmployeesTable } from "../components/EmployeesTable";
import { EmployeeModal } from "../components/EmployeeModal";
import { useEmployees } from "../queries/useEmployees";

import { useCreateEmployee } from "../mutations/useCreateEmployee";
import { useUpdateEmployee } from "../mutations/useUpdateEmployee";
import { useDeleteEmployee } from "../mutations/useDeleteEmployee";

import type { CreateEmployeeRequest, Employee } from "../types/employees.types";
import {
  MasterAddButton,
  MasterConfirmDialog,
  MasterPageHeader,
  MasterPageState,
} from "../../shared/components";
import { useMasterCrud } from "../../shared/hooks/useMasterCrud";

export default function EmployeesPage() {
  const {
    data: employees,
    isLoading,
    isError,
    isFetching,
    error,
    refetch,
  } = useEmployees();

  const createEmployee = useCreateEmployee();
  const updateEmployee = useUpdateEmployee();
  const deleteEmployee = useDeleteEmployee();

  const employeeList = employees ?? [];

  const isSubmitting = createEmployee.isPending || updateEmployee.isPending;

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
  } = useMasterCrud<Employee, CreateEmployeeRequest>({
    items: employeeList,
    create: (data) => createEmployee.mutateAsync(data),
    update: (id, data) => updateEmployee.mutateAsync({ id, data }),
    remove: (id) => deleteEmployee.mutateAsync(id),
    isSubmitting,
  });

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Employees"
        description="Manage employee master data."
        action={<MasterAddButton label="Add Employee" onClick={handleAdd} />}
      />
      <MasterPageState
        isLoading={isLoading}
        isError={isError && !employees}
        error={error}
        loadingMessage="Loading employees..."
        errorMessage="Failed to load employees."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      >
        <EmployeesTable
          employees={employeeList}
          onEdit={handleEdit}
          onDelete={handleDelete}
          isDeleting={deleteEmployee.isPending}
        />
      </MasterPageState>

      <EmployeeModal
        open={isModalVisible}
        employee={editingItem}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={itemToDelete !== null}
        title="Delete employee"
        description={`Delete "${itemToDelete?.name ?? ""}"? This cannot be undone. An employee who already has cash collections cannot be deleted; mark them inactive instead.`}
        isPending={deleteEmployee.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
