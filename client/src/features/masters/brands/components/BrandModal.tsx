import { useState, type FormEvent } from "react";

import { Input } from "@/shared/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import {
  MasterActiveField,
  MasterDataSelector,
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

import { useActiveDairies } from "../../dairies/queries/useDairies";

import type {
  Brand,
  BrandDairy,
  CreateBrandInput,
  GatepassDatePolicy,
} from "../types/brands.types";

interface BrandModalProps {
  open: boolean;
  brand: Brand | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: CreateBrandInput) => Promise<void>;
}

export function BrandModal({
  open,
  brand,
  isSubmitting = false,
  onClose,
  onSubmit,
}: BrandModalProps) {
  return (
    <MasterFormModal
      open={open}
      title={brand ? "Edit Brand" : "Add Brand"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <BrandModalForm
        key={brand?.id ?? "new"}
        brand={brand}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type BrandModalFormProps = Omit<BrandModalProps, "open">;

function BrandModalForm({
  brand,
  isSubmitting = false,
  onClose,
  onSubmit,
}: BrandModalFormProps) {
  const [name, setName] = useState(brand?.name ?? "");
  const [dairyId, setDairyId] = useState<number | null>(
    brand?.dairy_id ?? null,
  );
  const [gatepassDatePolicy, setGatepassDatePolicy] =
    useState<GatepassDatePolicy>(brand?.gatepass_date_policy ?? "SAME_DAY");
  const [isActive, setIsActive] = useState(brand?.is_active ?? true);

  const { data: dairies = [], isLoading: isDairiesLoading } =
    useActiveDairies();

  // Only active dairies are listed; keep an inactive current dairy selectable.
  const dairyOptions: BrandDairy[] =
    brand && !dairies.some((dairy) => dairy.id === brand.dairy_id)
      ? [...dairies, brand.master_dairy]
      : dairies;

  const isEditing = brand !== null;
  const trimmedName = name.trim();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting || !trimmedName || dairyId === null) {
      return;
    }

    await onSubmit({
      name: trimmedName,
      dairy_id: dairyId,
      gatepass_date_policy: gatepassDatePolicy,
      is_active: isActive,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <MasterField label="Brand Name" htmlFor="brand-name" required>
        <Input
          id="brand-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Amul"
          maxLength={100}
          required
          disabled={isSubmitting}
        />
      </MasterField>

      <MasterDataSelector
        id="brand-dairy"
        label="Dairy"
        placeholder="Select dairy"
        value={dairyId ?? undefined}
        onChange={(value) => setDairyId(value ?? null)}
        options={dairyOptions}
        isLoading={isDairiesLoading}
        disabled={isSubmitting}
        required
        getOptionLabel={(dairy) => dairy.name}
        getOptionValue={(dairy) => dairy.id}
      />

      <MasterField label="Gatepass Date Policy" htmlFor="brand-policy">
        <Select
          value={gatepassDatePolicy}
          onValueChange={(value) => {
            if (value) {
              setGatepassDatePolicy(value as GatepassDatePolicy);
            }
          }}
          disabled={isSubmitting}
        >
          <SelectTrigger id="brand-policy" className="w-full">
            <SelectValue />
          </SelectTrigger>

          <SelectContent>
            <SelectItem value="SAME_DAY">Same Day</SelectItem>
            <SelectItem value="PREVIOUS_DAY">Previous Day</SelectItem>
          </SelectContent>
        </Select>
      </MasterField>

      <MasterActiveField
        id="brand-active"
        checked={isActive}
        onCheckedChange={setIsActive}
        disabled={isSubmitting}
        description="Inactive brands are left out of the active list used for selection."
      />
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={!!trimmedName && dairyId !== null}
        submitLabel={isEditing ? "Update Brand" : "Create Brand"}
        onCancel={onClose}
      />
    </form>
  );
}
