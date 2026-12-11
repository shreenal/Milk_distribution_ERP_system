import { useState, type FormEvent } from "react";
import { Input } from "@/shared/components/ui/input";
import type { CreateEmployeeRequest, Employee } from "../types/employees.types";
import {
  MasterActiveField,
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

interface EmployeeModalProps {
  open: boolean;
  employee: Employee | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateEmployeeRequest) => Promise<void>;
}

export function EmployeeModal({
  open,
  employee,
  isSubmitting = false,
  onClose,
  onSubmit,
}: EmployeeModalProps) {
  return (
    // <Dialog
    //   open={open}
    //   onOpenChange={(value) => {
    //     if (!value && !isSubmitting) {
    //       onClose();
    //     }
    //   }}
    // >
    //   <DialogContent>
    //     <DialogHeader>
    //       <DialogTitle>
    //         {employee ? "Edit Employee" : "Add Employee"}
    //       </DialogTitle>
    //     </DialogHeader>

    //     {/*
    //       The form owns its state and is mounted only while the dialog is
    //       open, so values are initialised once per open. Background refetches
    //       of the list can no longer overwrite what the user is typing.
    //     */}
    //     {open && (
    //       <EmployeeForm
    //         key={employee?.id ?? "new"}
    //         employee={employee}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={employee ? "Edit Employee" : "Add Employee"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <EmployeeForm
        key={employee?.id ?? "new"}
        employee={employee}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type EmployeeFormProps = Omit<EmployeeModalProps, "open">;

function EmployeeForm({
  employee,
  isSubmitting = false,
  onClose,
  onSubmit,
}: EmployeeFormProps) {
  const [name, setName] = useState(employee?.name ?? "");
  const [contact, setContact] = useState(employee?.contact ?? "");
  const [isActive, setIsActive] = useState(employee?.is_active ?? true);

  const isEditing = employee !== null;
  const trimmedName = name.trim();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !trimmedName) {
      return;
    }

    // null (not undefined) so clearing a field actually reaches the backend.
    await onSubmit({
      name: trimmedName,
      contact: contact.trim() || null,
      is_active: isActive,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* <Field>
        <FieldLabel htmlFor="employee-name">
          Name <span className="text-destructive">*</span>
        </FieldLabel> */}
      <MasterField label="Name" htmlFor="employee-name" required>
        <Input
          id="employee-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          required
          disabled={isSubmitting}
          placeholder="Enter employee name"
        />
      </MasterField>

      {/* <Field>
        <FieldLabel htmlFor="employee-contact">
          Contact
        </FieldLabel> */}
      <MasterField label="Contact" htmlFor="employee-contact">
        <Input
          id="employee-contact"
          value={contact}
          onChange={(event) => setContact(event.target.value)}
          maxLength={20}
          disabled={isSubmitting}
          placeholder="Enter contact number"
        />
      </MasterField>

      {/* <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor="employee-active">
            Active
          </FieldLabel>

          <FieldDescription>
            Inactive employees are left out of the active list used for selection.
          </FieldDescription>
        </FieldContent>

        <Switch
          id="employee-active"
          checked={isActive}
          onCheckedChange={setIsActive}
          disabled={isSubmitting}
        />
      </Field> */}
      <MasterActiveField
        id="employee-active"
        checked={isActive}
        onCheckedChange={setIsActive}
        disabled={isSubmitting}
        description="Inactive employees are left out of the active list used for selection."
      />
      {/* <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={isSubmitting}
        >
          Cancel
        </Button>

        <Button
          type="submit"
          disabled={isSubmitting || !trimmedName}
        >
          {isSubmitting
            ? "Saving..."
            : isEditing
              ? "Update Employee"
              : "Create Employee"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={!!trimmedName}
        submitLabel={isEditing ? "Update Employee" : "Create Employee"}
        onCancel={onClose}
      />
    </form>
  );
}
