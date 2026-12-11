import { useState, type FormEvent } from "react";
import { Input } from "@/shared/components/ui/input";
import type {
  ExpenseType,
  CreateExpenseTypeRequest,
} from "../types/expense-types.types";
import {
  MasterActiveField,
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

interface ExpenseTypeModalProps {
  open: boolean;
  expenseType: ExpenseType | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateExpenseTypeRequest) => Promise<void>;
}

export function ExpenseTypeModal({
  open,
  expenseType,
  isSubmitting = false,
  onClose,
  onSubmit,
}: ExpenseTypeModalProps) {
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
    //         {expenseType ? "Edit Expense Type" : "Add Expense Type"}
    //       </DialogTitle>
    //     </DialogHeader>

    //     {/*
    //       The form owns its state and is mounted only while the dialog is
    //       open, so values are initialised once per open. Background refetches
    //       of the list can no longer overwrite what the user is typing.
    //     */}
    //     {open && (
    //       <ExpenseTypeForm
    //         key={expenseType?.id ?? "new"}
    //         expenseType={expenseType}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={expenseType ? "Edit Expense Type" : "Add Expense Type"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <ExpenseTypeForm
        key={expenseType?.id ?? "new"}
        expenseType={expenseType}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type ExpenseTypeFormProps = Omit<ExpenseTypeModalProps, "open">;

function ExpenseTypeForm({
  expenseType,
  isSubmitting = false,
  onClose,
  onSubmit,
}: ExpenseTypeFormProps) {
  const [name, setName] = useState(expenseType?.name ?? "");
  const [isActive, setIsActive] = useState(expenseType?.is_active ?? true);

  const isEditing = expenseType !== null;
  const trimmedName = name.trim();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !trimmedName) {
      return;
    }

    await onSubmit({
      name: trimmedName,
      is_active: isActive,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* <Field>
        <FieldLabel htmlFor="expense-type-name">
          Name <span className="text-destructive">*</span>
        </FieldLabel> */}
      <MasterField label="Name" htmlFor="expense-type-name" required>
        <Input
          id="expense-type-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          required
          disabled={isSubmitting}
          placeholder="Enter expense type"
        />
      </MasterField>

      {/* <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor="expense-type-active">
            Active
          </FieldLabel>

          <FieldDescription>
            Inactive expense types are left out of the active list used for selection.
          </FieldDescription>
        </FieldContent>

        <Switch
          id="expense-type-active"
          checked={isActive}
          onCheckedChange={setIsActive}
          disabled={isSubmitting}
        />
      </Field> */}
      <MasterActiveField
        id="expense-type-active"
        checked={isActive}
        onCheckedChange={setIsActive}
        disabled={isSubmitting}
        description="Inactive expense types are left out of the active list used for selection."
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
              ? "Update Expense Type"
              : "Create Expense Type"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={!!trimmedName}
        submitLabel={isEditing ? "Update Expense Type" : "Create Expense Type"}
        onCancel={onClose}
      />
    </form>
  );
}
