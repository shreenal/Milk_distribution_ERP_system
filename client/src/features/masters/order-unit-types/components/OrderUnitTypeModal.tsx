import { useState, type FormEvent } from "react";
import { Input } from "@/shared/components/ui/input";
import type {
  OrderUnitType,
  CreateOrderUnitTypeRequest,
} from "../types/order-unit-types.types";
import {
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

interface OrderUnitTypeModalProps {
  open: boolean;
  orderUnitType: OrderUnitType | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateOrderUnitTypeRequest) => Promise<void>;
}

export function OrderUnitTypeModal({
  open,
  orderUnitType,
  isSubmitting = false,
  onClose,
  onSubmit,
}: OrderUnitTypeModalProps) {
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
    //         {orderUnitType ? "Edit Order Unit Type" : "Add Order Unit Type"}
    //       </DialogTitle>
    //     </DialogHeader>

    //     {/* Mounted only while open, so state is initialised once per open and
    //         background refetches cannot overwrite what the user is typing. */}
    //     {open && (
    //       <OrderUnitTypeModalForm
    //         key={orderUnitType?.id ?? "new"}
    //         orderUnitType={orderUnitType}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={orderUnitType ? "Edit Order Unit Type" : "Add Order Unit Type"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <OrderUnitTypeModalForm
        key={orderUnitType?.id ?? "new"}
        orderUnitType={orderUnitType}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type OrderUnitTypeModalFormProps = Omit<OrderUnitTypeModalProps, "open">;

function OrderUnitTypeModalForm({
  orderUnitType,
  isSubmitting = false,
  onClose,
  onSubmit,
}: OrderUnitTypeModalFormProps) {
  const [name, setName] = useState(orderUnitType?.name ?? "");

  const isEditing = orderUnitType !== null;
  const trimmedName = name.trim();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !trimmedName) {
      return;
    }

    await onSubmit({ name: trimmedName });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* <div className="space-y-2">
        <Label htmlFor="order-unit-type-name">
          Name <span className="text-destructive">*</span>
        </Label> */}
      <MasterField label="Name" htmlFor="order-unit-type-name" required>
        <Input
          id="order-unit-type-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={50}
          required
          disabled={isSubmitting}
          placeholder="Enter order unit type name"
        />
      </MasterField>

      {/* <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={isSubmitting}
        >
          Cancel
        </Button>

        <Button type="submit" disabled={isSubmitting || !trimmedName}>
          {isSubmitting
            ? "Saving..."
            : isEditing
              ? "Update Order Unit Type"
              : "Create Order Unit Type"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={!!trimmedName}
        submitLabel={
          isEditing ? "Update Order Unit Type" : "Create Order Unit Type"
        }
        onCancel={onClose}
      />
    </form>
  );
}
