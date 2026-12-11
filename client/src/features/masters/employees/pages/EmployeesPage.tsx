import { useState } from "react";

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

export default function EmployeesPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmployeeId, setEditingEmployeeId] = useState<number | null>(
    null,
  );
  const [employeeToDelete, setEmployeeToDelete] = useState<Employee | null>(
    null,
  );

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

  const editingEmployee =
    employeeList.find((employee) => employee.id === editingEmployeeId) ?? null;

  // If the employee being edited disappears (e.g. deleted elsewhere), close
  // the dialog instead of silently switching it to "Add" mode.
  const isModalVisible =
    isModalOpen && (editingEmployeeId === null || editingEmployee !== null);

  const isSubmitting = createEmployee.isPending || updateEmployee.isPending;

  const handleAdd = () => {
    setEditingEmployeeId(null);
    setIsModalOpen(true);
  };

  const handleEdit = (id: number) => {
    setEditingEmployeeId(id);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingEmployeeId(null);
  };

  const handleCloseModal = () => {
    if (isSubmitting) {
      return;
    }

    closeModal();
  };

  const handleSubmit = async (data: CreateEmployeeRequest) => {
    try {
      if (editingEmployeeId === null) {
        await createEmployee.mutateAsync(data);
      } else {
        await updateEmployee.mutateAsync({
          id: editingEmployeeId,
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
    setEmployeeToDelete(
      employeeList.find((employee) => employee.id === id) ?? null,
    );
  };

  const handleConfirmDelete = async () => {
    if (!employeeToDelete) {
      return;
    }

    try {
      await deleteEmployee.mutateAsync(employeeToDelete.id);
    } catch {
      // Error toast is shown by the mutation hook.
    } finally {
      setEmployeeToDelete(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <MasterPageHeader
        title="Employees"
        description="Manage employee master data."
        // action={
        //   <Button onClick={handleAdd}>
        //     <Plus className="mr-2 size-4" />
        //     Add Employee
        //   </Button>
        // }
        action={<MasterAddButton label="Add Employee" onClick={handleAdd} />}
      />

      {/* {isLoading ? (
        <div className="p-6 text-center text-muted-foreground">
          Loading employees...
        </div>
      ) : isError && !employees ? (
        <div className="space-y-3 p-6 text-center">
          <p className="text-destructive">
            {getApiErrorMessage(error, "Failed to load employees.")}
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
        employee={editingEmployee}
        isSubmitting={isSubmitting}
        onClose={handleCloseModal}
        onSubmit={handleSubmit}
      />

      <MasterConfirmDialog
        open={employeeToDelete !== null}
        title="Delete employee"
        description={`Delete "${employeeToDelete?.name ?? ""}"? This cannot be undone. An employee who already has cash collections cannot be deleted; mark them inactive instead.`}
        isPending={deleteEmployee.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setEmployeeToDelete(null)}
      />
    </div>
  );
}
