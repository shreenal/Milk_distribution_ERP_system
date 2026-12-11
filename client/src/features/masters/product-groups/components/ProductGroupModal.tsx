import { useState, type FormEvent } from "react";
import { Input } from "@/shared/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";

import type {
  CreateProductGroupRequest,
  ProductGroup,
  SupplyCategory,
} from "../types/product-groups.types";
import {
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

interface ProductGroupModalProps {
  open: boolean;
  productGroup: ProductGroup | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateProductGroupRequest) => Promise<void>;
}

export function ProductGroupModal({
  open,
  productGroup,
  isSubmitting = false,
  onClose,
  onSubmit,
}: ProductGroupModalProps) {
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
    //         {productGroup ? "Edit Product Group" : "Add Product Group"}
    //       </DialogTitle>
    //     </DialogHeader>

    //     {/* Mounted only while open, so state is initialised once per open and
    //         background refetches cannot overwrite what the user is typing. */}
    //     {open && (
    //       <ProductGroupModalForm
    //         key={productGroup?.id ?? "new"}
    //         productGroup={productGroup}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={productGroup ? "Edit Product Group" : "Add Product Group"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <ProductGroupModalForm
        key={productGroup?.id ?? "new"}
        productGroup={productGroup}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type ProductGroupModalFormProps = Omit<ProductGroupModalProps, "open">;

function ProductGroupModalForm({
  productGroup,
  isSubmitting = false,
  onClose,
  onSubmit,
}: ProductGroupModalFormProps) {
  const [name, setName] = useState(productGroup?.name ?? "");
  const [category, setCategory] = useState<SupplyCategory | "">(
    productGroup?.category ?? "",
  );

  const isEditing = productGroup !== null;
  const trimmedName = name.trim();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !trimmedName || !category) {
      return;
    }

    await onSubmit({ name: trimmedName, category });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* <div className="space-y-2">
        <Label htmlFor="product-group-name">
          Name <span className="text-destructive">*</span>
        </Label> */}
      <MasterField label="Name" htmlFor="product-group-name" required>
        <Input
          id="product-group-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Full Cream Milk"
          maxLength={100}
          required
          disabled={isSubmitting}
        />
      </MasterField>

      {/* <div className="space-y-2">
        <Label htmlFor="product-group-category">
          Supply Category <span className="text-destructive">*</span>
        </Label> */}
      <MasterField
        label="Supply Category"
        htmlFor="product-group-category"
        required
        description={
          isEditing
            ? "The category cannot change while procurement rules exist for this group."
            : undefined
        }
      >
        <Select
          value={category}
          onValueChange={(value) => setCategory(value as SupplyCategory)}
          disabled={isSubmitting}
        >
          <SelectTrigger id="product-group-category" className="w-full">
            <SelectValue placeholder="Select category" />
          </SelectTrigger>

          <SelectContent>
            <SelectItem value="MILK">MILK</SelectItem>
            <SelectItem value="NON_MILK">NON_MILK</SelectItem>
          </SelectContent>
        </Select>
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

        <Button type="submit" disabled={isSubmitting || !trimmedName || !category}>
          {isSubmitting
            ? "Saving..."
            : isEditing
              ? "Update Product Group"
              : "Create Product Group"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={Boolean(trimmedName && category)}
        submitLabel={
          isEditing ? "Update Product Group" : "Create Product Group"
        }
        onCancel={onClose}
      />
    </form>
  );
}
