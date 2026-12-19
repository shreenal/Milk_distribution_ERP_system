import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useProductById } from "../queries/useProducts";
import { useCreateProduct } from "../mutations/useCreateProduct";
import { useUpdateProduct } from "../mutations/useUpdateProduct";
import {
  MasterActiveField,
  MasterDataSelector,
  MasterField,
} from "../../shared/components";
import { useBrands } from "../../brands/queries/useBrands";
import { useProductGroups } from "../../product-groups/queries/useProductGroups";
import { useProductTypes } from "../../product-types/queries/useProductTypes";
import { usePackagingTypes } from "../../packaging-types/queries/usePackagingTypes";
import { useProductOrderUnits } from "@/features/masters/product-order-units/queries/useProductOrderUnits";
import { createProductSchema } from "../schema/products.schema";
import type { CreateProductFormData } from "../schema/products.schema";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/shared/components/ui/drawer";
import { FieldGroup, FieldSet } from "@/shared/components/ui/field";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { z } from "zod";
import { ScrollArea } from "@/shared/components/ui/scroll-area";

interface ProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  productId: number | null;
}

export default function ProductModal({
  isOpen,
  onClose,
  productId,
}: ProductModalProps) {
  const { data: product } = useProductById(productId);
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct(productId);
  const { data: allBrands = [], isLoading: isBrandsLoading } = useBrands();

  // Only active brands can be picked; keep an inactive current brand visible.
  const brands = allBrands.filter(
    (brand) => brand.is_active || brand.id === product?.brand_id,
  );

  const { data: productGroups = [], isLoading: isProductGroupsLoading } =
    useProductGroups();

  const { data: productTypes = [], isLoading: isProductTypesLoading } =
    useProductTypes();

  const { data: packagingTypes = [], isLoading: isPackagingTypesLoading } =
    usePackagingTypes();

  const {
    data: productOrderUnits = [],
    isLoading: isProductOrderUnitsLoading,
  } = useProductOrderUnits();
  const {
    register,
    control,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<
    z.input<typeof createProductSchema>,
    unknown,
    CreateProductFormData
  >({
    resolver: zodResolver(createProductSchema),
  });

  // The backend rejects a product type that belongs to a different brand.
  const selectedBrandId = watch("brand_id");
  const selectedGroupId = watch("product_group_id");
  const isMilkGroup =
    productGroups.find((g) => g.id === selectedGroupId)?.category === "MILK";
  const brandProductTypes = productTypes.filter(
    (type) => type.brand_id === selectedBrandId,
  );

  useEffect(() => {
    if (isOpen && product) {
      reset({
        name: product.name,
        hsn_code: product.hsn_code ?? undefined,
        brand_id: product.brand_id,
        product_group_id: product.product_group_id,
        product_type_id: product.product_type_id || undefined,
        packaging_type_id: product.packaging_type_id || undefined,
        packaging_size: Number(product.packaging_size),
        product_order_unit_id: product.product_order_unit_id,
        packaging_unit: product.packaging_unit,
        gst_percentage: Number(product.gst_percentage),
        is_active: product.is_active,
        show_by_default: product.show_by_default,
        display_order: product.display_order ?? undefined,
      });
    } else {
      reset({
        name: "",
        hsn_code: undefined,
        gst_percentage: 0,
        is_active: true,
      });
    }
  }, [isOpen, product, reset]);

  const onSubmit = async (data: CreateProductFormData) => {
    // null (not undefined) so clearing a type actually reaches the backend.
    const payload = {
      ...data,
      hsn_code: data.hsn_code?.trim() ? data.hsn_code.trim() : null,
      product_type_id: data.product_type_id ?? null,
      packaging_type_id: isMilkGroup ? null : (data.packaging_type_id ?? null),
    };
    try {
      if (productId) {
        await updateProduct.mutateAsync(payload);
      } else {
        await createProduct.mutateAsync(payload);
      }
      reset();
      onClose();
    } catch {
      // The mutation hook already showed the error; keep the sheet open so
      // the user's input is not lost.
    }
  };

  return (
    <Drawer
      open={isOpen}
      onOpenChange={onClose}
      swipeDirection="right"
      modal={true}
    >
      <DrawerContent className="[--drawer-inset:--spacing(4)] rounded-2xl after:hidden">
        <DrawerHeader>
          <DrawerTitle>
            {productId ? "Edit Product" : "Create Product"}
          </DrawerTitle>

          <DrawerDescription>
            {productId
              ? "Update the product details below."
              : "Enter the details to create a new product."}
          </DrawerDescription>
        </DrawerHeader>

        <ScrollArea className="flex-1 min-h-0 p-4">
          <form id="product-form" onSubmit={handleSubmit(onSubmit)}>
            <div className="p-4">
              <FieldSet>
                <FieldGroup>
                  {/* Product Name */}
                  <MasterField
                    label="Product Name"
                    htmlFor="product-name"
                    required
                    error={errors.name?.message}
                  >
                    <Input
                      id="product-name"
                      maxLength={120}
                      placeholder="e.g., Govind Cow Milk Pouch 500ML"
                      {...register("name")}
                      aria-invalid={!!errors.name}
                    />
                  </MasterField>

                  {/* HSN Code */}
                  <MasterField
                    label="HSN Code"
                    htmlFor="product-hsn-code"
                    error={errors.hsn_code?.message}
                    description="Optional GST classification. 4, 6 or 8 digits. Many products can share one HSN."
                  >
                    <Input
                      id="product-hsn-code"
                      inputMode="numeric"
                      maxLength={8}
                      placeholder="e.g., 0401"
                      {...register("hsn_code")}
                      aria-invalid={!!errors.hsn_code}
                    />
                  </MasterField>
                  {/* Brand ID */}
                  <Controller
                    name="brand_id"
                    control={control}
                    render={({ field }) => (
                      <MasterDataSelector
                        id="product-brand"
                        label="Brand"
                        placeholder="Select brand"
                        value={field.value}
                        onChange={(value) => {
                          field.onChange(value);
                          setValue("product_type_id", undefined);
                        }}
                        options={brands}
                        isLoading={isBrandsLoading}
                        disabled={productId !== null}
                        error={errors.brand_id?.message}
                        required
                        getOptionLabel={(brand) => brand.name}
                        getOptionValue={(brand) => brand.id}
                      />
                    )}
                  />

                  {/* Product Group ID */}
                  <Controller
                    name="product_group_id"
                    control={control}
                    render={({ field }) => (
                      <MasterDataSelector
                        label="Product Group"
                        id="product-group"
                        placeholder="Select product group"
                        value={field.value}
                        onChange={(value) => {
                          field.onChange(value);
                          const category = productGroups.find(
                            (g) => g.id === value,
                          )?.category;
                          if (category === "MILK")
                            setValue("packaging_type_id", undefined);
                        }}
                        options={productGroups}
                        isLoading={isProductGroupsLoading}
                        error={errors.product_group_id?.message}
                        required
                        getOptionLabel={(group) => group.name}
                        getOptionValue={(group) => group.id}
                      />
                    )}
                  />

                  {/* Product Type ID */}
                  <Controller
                    name="product_type_id"
                    control={control}
                    render={({ field }) => (
                      <MasterDataSelector
                        label="Product Type"
                        id="product-type"
                        placeholder={
                          selectedBrandId
                            ? "No product type"
                            : "Select a brand first"
                        }
                        value={field.value ?? undefined}
                        onChange={field.onChange}
                        options={brandProductTypes}
                        isLoading={isProductTypesLoading}
                        error={errors.product_type_id?.message}
                        getOptionLabel={(type) => type.name}
                        getOptionValue={(type) => type.id}
                        noneLabel="No product type"
                      />
                    )}
                  />

                  {/* Packaging Type ID */}
                  <Controller
                    name="packaging_type_id"
                    control={control}
                    render={({ field }) => (
                      <MasterDataSelector
                        label="Packaging Type"
                        id="product-packaging-type"
                        placeholder="No packaging type"
                        value={field.value ?? undefined}
                        onChange={field.onChange}
                        options={packagingTypes}
                        isLoading={isPackagingTypesLoading}
                        error={errors.packaging_type_id?.message}
                        getOptionLabel={(type) => type.name}
                        getOptionValue={(type) => type.id}
                        noneLabel="No packaging type"
                        disabled={isMilkGroup}
                        description={
                          isMilkGroup
                            ? "MILK products cannot have a packaging type."
                            : undefined
                        }
                      />
                    )}
                  />

                  {/* Product Order Unit */}
                  <Controller
                    name="product_order_unit_id"
                    control={control}
                    render={({ field }) => (
                      <MasterDataSelector
                        label="Product Order Unit"
                        id="product-order-unit"
                        placeholder="Select product order unit"
                        value={field.value}
                        onChange={field.onChange}
                        options={productOrderUnits}
                        isLoading={isProductOrderUnitsLoading}
                        error={errors.product_order_unit_id?.message}
                        required
                        getOptionLabel={(unit) =>
                          `${unit.order_unit_type?.name ?? "Order Unit"} - ${unit.units_per_order_unit} units - ${unit.pricing_quantity} ${unit.pricing_unit}`
                        }
                        getOptionValue={(unit) => unit.id}
                      />
                    )}
                  />

                  {/* Packaging Size */}
                  <MasterField
                    label="Packaging Size"
                    htmlFor="packaging_size"
                    required
                    error={errors.packaging_size?.message}
                  >
                    <Input
                      id="packaging_size"
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder="e.g., 1.00"
                      {...register("packaging_size", {
                        valueAsNumber: true,
                      })}
                      aria-invalid={!!errors.packaging_size}
                    />
                  </MasterField>

                  {/* Packaging Unit */}
                  {/* <Field>
                  <FieldLabel htmlFor="packaging_unit">
                    Packaging Unit *
                  </FieldLabel> */}
                  <MasterField
                    label="Packaging Unit"
                    htmlFor="packaging_unit"
                    required
                    error={errors.packaging_unit?.message}
                  >
                    <Input
                      id="packaging_unit"
                      maxLength={20}
                      placeholder="e.g., Litre, Pack, kg"
                      {...register("packaging_unit")}
                      aria-invalid={!!errors.packaging_unit}
                    />
                  </MasterField>

                  {/*GST Percentage */}
                  {/* <Field>
                  <FieldLabel htmlFor="gst_percentage">
                    GST Percentage
                  </FieldLabel> */}
                  <MasterField
                    label="GST Percentage"
                    htmlFor="gst_percentage"
                    required
                    error={errors.gst_percentage?.message}
                  >
                    <Input
                      id="gst_percentage"
                      type="number"
                      step="0.01"
                      min="0"
                      max="28"
                      placeholder="0-28%"
                      {...register("gst_percentage", {
                        setValueAs: (value) =>
                          value === "" || value == null
                            ? undefined
                            : Number(value),
                      })}
                      aria-invalid={!!errors.gst_percentage}
                    />
                  </MasterField>

                  {/* Display Order */}
                  {/* <Field>
                  <FieldLabel htmlFor="display_order">
                    Display Order
                  </FieldLabel> */}
                  <MasterField
                    label="Display Order"
                    htmlFor="display_order"
                    required
                    error={errors.display_order?.message}
                  >
                    <Input
                      id="display_order"
                      type="number"
                      step="1"
                      min="0"
                      placeholder="e.g., 1"
                      {...register("display_order", {
                        setValueAs: (value) =>
                          value === "" || value == null ? null : Number(value),
                      })}
                      aria-invalid={!!errors.display_order}
                    />
                  </MasterField>

                  {/* Is Active */}
                  <Controller
                    name="is_active"
                    control={control}
                    render={({ field }) => (
                      <MasterActiveField
                        id="is_active"
                        label="Active"
                        checked={!!field.value}
                        onCheckedChange={field.onChange}
                      />
                    )}
                  />

                  {/* Show By Default */}
                  <Controller
                    name="show_by_default"
                    control={control}
                    render={({ field }) => (
                      <MasterActiveField
                        id="show_by_default"
                        label="Show by Default"
                        checked={!!field.value}
                        onCheckedChange={field.onChange}
                      />
                    )}
                  />
                </FieldGroup>
              </FieldSet>
            </div>
          </form>
        </ScrollArea>
        <DrawerFooter>
          <Button
            type="submit"
            form="product-form"
            disabled={createProduct.isPending || updateProduct.isPending}
          >
            {productId ? "Update Product" : "Create Product"}
          </Button>

          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
