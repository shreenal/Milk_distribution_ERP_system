import { useState, type FormEvent } from "react";
import { Input } from "@/shared/components/ui/input";

import type {
  CreateTrayTypeInput,
  TrayBrand,
  TrayType,
} from "../types/trays.types";
import {
  MasterActiveField,
  MasterDataSelector,
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

interface TrayModalProps {
  open: boolean;
  tray: TrayType | null;
  brands: TrayBrand[];
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateTrayTypeInput) => Promise<void>;
}

export function TrayModal({
  open,
  tray,
  brands,
  isSubmitting = false,
  onClose,
  onSubmit,
}: TrayModalProps) {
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
    //         {tray ? "Edit Tray Type" : "Add Tray Type"}
    //       </DialogTitle>
    //     </DialogHeader>

    //     {/* Mounted only while open, so state is initialised once per open and
    //         background refetches cannot overwrite what the user is typing. */}
    //     {open && (
    //       <TrayModalForm
    //         key={tray?.id ?? "new"}
    //         tray={tray}
    //         brands={brands}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={tray ? "Edit tray" : "Add tray"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <TrayModalForm
        key={tray?.id ?? "new"}
        tray={tray}
        brands={brands}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type TrayModalFormProps = Omit<TrayModalProps, "open">;

function TrayModalForm({
  tray,
  brands,
  isSubmitting = false,
  onClose,
  onSubmit,
}: TrayModalFormProps) {
  const [brandId, setBrandId] = useState<number | null>(tray?.brand_id ?? null);
  const [color, setColor] = useState(tray?.color ?? "");
  const [description, setDescription] = useState(tray?.description ?? "");
  const [isActive, setIsActive] = useState(tray?.is_active ?? true);

  // Only active brands are listed; keep an inactive current brand selectable.
  const brandOptions: TrayBrand[] =
    tray && !brands.some((brand) => brand.id === tray.brand_id)
      ? [...brands, tray.master_brand]
      : brands;

  const isEditing = tray !== null;
  const trimmedColor = color.trim();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || brandId === null || !trimmedColor) {
      return;
    }

    // An empty description is sent as null so it clears on edit.
    await onSubmit({
      brand_id: brandId,
      color: trimmedColor,
      description: description.trim() || null,
      is_active: isActive,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* <Field>
        <FieldLabel htmlFor="tray-brand">
          Brand <span className="text-destructive">*</span>
        </FieldLabel> */}
      <MasterDataSelector
        id="tray-brand"
        label="Brand"
        placeholder="Select brand"
        value={brandId ?? undefined}
        onChange={(value) => setBrandId(value ?? null)}
        options={brandOptions}
        isLoading={false}
        disabled={isSubmitting}
        required
        description={
          isEditing
            ? "The brand cannot change while tray rules or historical orders reference this tray type."
            : undefined
        }
        getOptionLabel={(brand) => brand.name}
        getOptionValue={(brand) => brand.id}
      />

      {/* <Field>
        <FieldLabel htmlFor="tray-color">
          Color <span className="text-destructive">*</span>
        </FieldLabel> */}
      <MasterField label="Color" htmlFor="tray-color" required>
        <Input
          id="tray-color"
          value={color}
          onChange={(event) => setColor(event.target.value)}
          placeholder="e.g. Blue"
          maxLength={50}
          disabled={isSubmitting}
          required
        />
      </MasterField>

      {/* <Field>
        <FieldLabel htmlFor="tray-description">
          Description
        </FieldLabel> */}
      <MasterField label="Description" htmlFor="tray-description">
        <Input
          id="tray-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Optional description"
          maxLength={255}
          disabled={isSubmitting}
        />
      </MasterField>

      {/* <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor="tray-active">
            Active
          </FieldLabel>

          <FieldDescription>
            Inactive tray types are left out of the active list used for selection.
          </FieldDescription>
        </FieldContent>

        <Switch
          id="tray-active"
          checked={isActive}
          onCheckedChange={setIsActive}
          disabled={isSubmitting}
        />
      </Field> */}
      <MasterActiveField
        id="tray-active"
        checked={isActive}
        onCheckedChange={setIsActive}
        disabled={isSubmitting}
        description="Inactive tray are left out of the active list used for selection."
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
          disabled={
            isSubmitting ||
            brandId === null ||
            !trimmedColor
          }
        >
          {isSubmitting
            ? "Saving..."
            : isEditing
              ? "Update Tray Type"
              : "Create Tray Type"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={brandId !== null && !!trimmedColor}
        submitLabel={isEditing ? "Update Tray" : "Create Tray"}
        onCancel={onClose}
      />
    </form>
  );
}
