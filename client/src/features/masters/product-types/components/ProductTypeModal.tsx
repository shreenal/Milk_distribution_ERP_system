import { useState, type FormEvent } from "react";
import { Input } from "@/shared/components/ui/input";

import type { Brand } from "../../brands/types/brands.types";
import type {
  CreateProductTypeRequest,
  ProductType,
} from "../types/product-types.types";
import {
  MasterDataSelector,
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

type BrandOption = Pick<Brand, "id" | "name">;

interface ProductTypeModalProps {
  open: boolean;
  productType: ProductType | null;
  brands: BrandOption[];
  isBrandsLoading?: boolean;
  brandsError?: boolean;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateProductTypeRequest) => Promise<void>;
}

export function ProductTypeModal({
  open,
  productType,
  brands,
  isBrandsLoading = false,
  brandsError = false,
  isSubmitting = false,
  onClose,
  onSubmit,
}: ProductTypeModalProps) {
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
    //         {productType ? "Edit Product Type" : "Add Product Type"}
    //       </DialogTitle>
    //     </DialogHeader>

    //     {/* Mounted only while open, so state is initialised once per open and
    //         background refetches cannot overwrite what the user is typing. */}
    //     {open && (
    //       <ProductTypeModalForm
    //         key={productType?.id ?? "new"}
    //         productType={productType}
    //         brands={brands}
    //         isBrandsLoading={isBrandsLoading}
    //         brandsError={brandsError}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={productType ? "Edit Product Type" : "Add Product Type"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <ProductTypeModalForm
        key={productType?.id ?? "new"}
        productType={productType}
        brands={brands}
        isBrandsLoading={isBrandsLoading}
        brandsError={brandsError}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type ProductTypeModalFormProps = Omit<ProductTypeModalProps, "open">;

function ProductTypeModalForm({
  productType,
  brands,
  isBrandsLoading = false,
  brandsError = false,
  isSubmitting = false,
  onClose,
  onSubmit,
}: ProductTypeModalFormProps) {
  const [brandId, setBrandId] = useState<number | null>(
    productType?.brand_id ?? null,
  );
  const [name, setName] = useState(productType?.name ?? "");

  // Only active brands are listed; keep an inactive current brand selectable.
  const brandOptions: BrandOption[] =
    productType && !brands.some((brand) => brand.id === productType.brand_id)
      ? [...brands, productType.master_brand]
      : brands;

  const isEditing = productType !== null;
  const trimmedName = name.trim();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || brandId === null || !trimmedName) {
      return;
    }

    await onSubmit({ brand_id: brandId, name: trimmedName });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* <div className="space-y-2">
        <Label htmlFor="product-type-brand">
          Brand <span className="text-destructive">*</span>
        </Label> */}
      {/* <Select
          value={brandId !== null ? String(brandId) : ""}
          onValueChange={(value) => {
            setBrandId(value ? Number(value) : null);
          }}
          disabled={isSubmitting || isBrandsLoading}
        >
          <SelectTrigger
            id="product-type-brand"
            className="w-full"
            aria-required="true"
          >
            <SelectValue
              placeholder={
                isBrandsLoading ? "Loading brands..." : "Select brand"
              }
            />
          </SelectTrigger>

          <SelectContent>
            <SelectGroup>
              {brandOptions.map((brand) => (
                <SelectItem key={brand.id} value={String(brand.id)}>
                  {brand.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>

        {brandsError && (
          <p className="text-xs text-destructive">Failed to load brands.</p>
        )}

        {isEditing && (
          <p className="text-xs text-muted-foreground">
            The brand cannot change while products or tray rules use this
            product type.
          </p>
        )} */}
      <MasterDataSelector
        id="product-type-brand"
        label="Brand"
        placeholder="Select brand"
        value={brandId ?? undefined}
        onChange={(value) => setBrandId(value ?? null)}
        options={brandOptions}
        isLoading={isBrandsLoading}
        disabled={isSubmitting}
        error={brandsError ? "Failed to load brands." : undefined}
        description={
          isEditing
            ? "The brand cannot change while products or tray rules use this product type."
            : undefined
        }
        required
        getOptionLabel={(brand) => brand.name}
        getOptionValue={(brand) => brand.id}
      />

      {/* <div className="space-y-2">
        <Label htmlFor="product-type-name">
          Name <span className="text-destructive">*</span>
        </Label> */}
      <MasterField label="Name" htmlFor="product-type-name" required>
        <Input
          id="product-type-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Enter product type name"
          maxLength={100}
          disabled={isSubmitting}
          required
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

        <Button type="submit" disabled={isSubmitting || brandId === null || !trimmedName}>
          {isSubmitting
            ? "Saving..."
            : isEditing
              ? "Update Product Type"
              : "Create Product Type"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={brandId !== null && !!trimmedName}
        submitLabel={isEditing ? "Update Product Type" : "Create Product Type"}
        onCancel={onClose}
      />
    </form>
  );
}
