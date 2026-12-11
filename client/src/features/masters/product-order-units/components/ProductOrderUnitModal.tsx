import { useState, type FormEvent } from "react";
import { Input } from "@/shared/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";

import { useOrderUnitTypes } from "../../order-unit-types/queries/useOrderUnitTypes";

import type {
  CreateProductOrderUnitRequest,
  PricingUnit,
  ProductOrderUnit,
} from "../types/product-order-units.types";
import {
  MasterDataSelector,
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

const PRICING_UNITS: PricingUnit[] = ["L", "KG"];

interface ProductOrderUnitModalProps {
  open: boolean;
  productOrderUnit: ProductOrderUnit | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateProductOrderUnitRequest) => Promise<void>;
}

export function ProductOrderUnitModal({
  open,
  productOrderUnit,
  isSubmitting = false,
  onClose,
  onSubmit,
}: ProductOrderUnitModalProps) {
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
    //         {productOrderUnit ? "Edit Product Order Unit" : "Add Product Order Unit"}
    //       </DialogTitle>
    //     </DialogHeader>

    //     {/* Mounted only while open, so state is initialised once per open and
    //         background refetches cannot overwrite what the user is typing. */}
    //     {open && (
    //       <ProductOrderUnitModalForm
    //         key={productOrderUnit?.id ?? "new"}
    //         productOrderUnit={productOrderUnit}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={
        productOrderUnit ? "Edit Product Order Unit " : "Add Product Order Unit"
      }
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <ProductOrderUnitModalForm
        key={productOrderUnit?.id ?? "new"}
        productOrderUnit={productOrderUnit}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type ProductOrderUnitModalFormProps = Omit<ProductOrderUnitModalProps, "open">;

function ProductOrderUnitModalForm({
  productOrderUnit,
  isSubmitting = false,
  onClose,
  onSubmit,
}: ProductOrderUnitModalFormProps) {
  const { data: orderUnitTypes = [], isLoading: isOrderUnitTypesLoading } =
    useOrderUnitTypes();

  const [orderUnitTypeId, setOrderUnitTypeId] = useState<number | null>(
    productOrderUnit?.order_unit_type_id ?? null,
  );
  const [unitsPerOrderUnit, setUnitsPerOrderUnit] = useState(
    productOrderUnit ? String(productOrderUnit.units_per_order_unit) : "",
  );
  const [pricingQuantity, setPricingQuantity] = useState(
    productOrderUnit ? String(Number(productOrderUnit.pricing_quantity)) : "",
  );
  const [pricingUnit, setPricingUnit] = useState<PricingUnit | "">(
    productOrderUnit?.pricing_unit ?? "",
  );

  const isEditing = productOrderUnit !== null;

  // Mirrors the backend DTO: integer >= 1, quantity 0.001..9,999,999.999.
  const units = Number(unitsPerOrderUnit);
  const quantity = Number(pricingQuantity);
  const isValid =
    orderUnitTypeId !== null &&
    unitsPerOrderUnit.trim() !== "" &&
    Number.isInteger(units) &&
    units >= 1 &&
    pricingQuantity.trim() !== "" &&
    /^\d{1,7}(\.\d{1,3})?$/.test(pricingQuantity.trim()) &&
    quantity >= 0.001 &&
    quantity <= 9999999.999 &&
    pricingUnit !== "";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !isValid) {
      return;
    }

    await onSubmit({
      order_unit_type_id: orderUnitTypeId!,
      units_per_order_unit: units,
      pricing_quantity: quantity,
      pricing_unit: pricingUnit as PricingUnit,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* <div className="space-y-2">
        <Label htmlFor="pou-type">
          Order Unit Type <span className="text-destructive">*</span>
        </Label> */}
      {/* <Select
          value={orderUnitTypeId !== null ? String(orderUnitTypeId) : ""}
          onValueChange={(value) => setOrderUnitTypeId(Number(value))}
          disabled={isSubmitting}
        >
          <SelectTrigger id="pou-type">
            <SelectValue placeholder="Select an order unit type" />
          </SelectTrigger>

          <SelectContent>
            {orderUnitTypes.map((orderUnitType) => (
              <SelectItem
                key={orderUnitType.id}
                value={String(orderUnitType.id)}
              >
                {orderUnitType.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select> */}
      <MasterDataSelector
        id="pou-type"
        label="Order Unit Type"
        placeholder="Select an order unit type"
        value={orderUnitTypeId ?? undefined}
        onChange={(value) => setOrderUnitTypeId(value ?? null)}
        options={orderUnitTypes}
        isLoading={isOrderUnitTypesLoading}
        disabled={isSubmitting}
        required
        getOptionLabel={(orderUnitType) => orderUnitType.name}
        getOptionValue={(orderUnitType) => orderUnitType.id}
      />

      {/* <div className="space-y-2">
        <Label htmlFor="pou-units">
          Units per Order Unit <span className="text-destructive">*</span>
        </Label> */}
      <MasterField label="Units per Order Unit" htmlFor="pou-units" required>
        <Input
          id="pou-units"
          type="number"
          min={1}
          step={1}
          value={unitsPerOrderUnit}
          onChange={(event) => setUnitsPerOrderUnit(event.target.value)}
          placeholder="Enter units per order unit"
          disabled={isSubmitting}
          required
        />
      </MasterField>

      {/* <div className="space-y-2">
        <Label htmlFor="pou-quantity">
          Pricing Quantity <span className="text-destructive">*</span>
        </Label> */}
      <MasterField label="Pricing Quantity" htmlFor="pou-quantity" required>
        <Input
          id="pou-quantity"
          type="number"
          min={0.001}
          max={9999999.999}
          step={0.001}
          value={pricingQuantity}
          onChange={(event) => setPricingQuantity(event.target.value)}
          placeholder="Enter pricing quantity"
          disabled={isSubmitting}
          required
        />
      </MasterField>

      {/* <div className="space-y-2">
        <Label htmlFor="pou-unit">
          Pricing Unit <span className="text-destructive">*</span>
        </Label> */}
      <MasterField label="Pricing Unit" htmlFor="pou-unit" required>
        <Select
          value={pricingUnit}
          onValueChange={(value) => setPricingUnit(value as PricingUnit)}
          disabled={isSubmitting}
        >
          <SelectTrigger id="pou-unit" className="w-full">
            <SelectValue placeholder="Select a pricing unit" />
          </SelectTrigger>

          <SelectContent>
            {PRICING_UNITS.map((unit) => (
              <SelectItem key={unit} value={unit}>
                {unit}
              </SelectItem>
            ))}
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

        <Button type="submit" disabled={isSubmitting || !isValid}>
          {isSubmitting
            ? "Saving..."
            : isEditing
              ? "Update Product Order Unit"
              : "Create Product Order Unit"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={isValid}
        submitLabel={
          isEditing ? "Update Product Order Unit" : "Create Product Order Unit"
        }
        onCancel={onClose}
      />
    </form>
  );
}
