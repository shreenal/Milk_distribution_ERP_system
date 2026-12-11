import { useState, type FormEvent } from "react";

import { Input } from "@/shared/components/ui/input";
import {
  MasterActiveField,
  MasterDataSelector,
  MasterField,
  MasterFormFooter,
  MasterFormModal,
} from "../../shared/components";

import type { Client, CreateClientRequest } from "../types/client.types";

interface SelectorOption {
  id: number;
  name: string;
}

interface ClientModalProps {
  open: boolean;
  client: Client | null;

  groups: SelectorOption[];
  distributors: SelectorOption[];

  isSubmitting?: boolean;

  onClose: () => void;
  onSubmit: (data: CreateClientRequest) => Promise<void>;
}

export function ClientModal({
  open,
  client,
  groups,
  distributors,
  isSubmitting = false,
  onClose,
  onSubmit,
}: ClientModalProps) {
  return (
    // <Dialog
    //   open={open}
    //   onOpenChange={(value) => {
    //     if (!value && !isSubmitting) {
    //       onClose();
    //     }
    //   }}
    // >
    //   <DialogContent className="sm:max-w-lg">
    //     <DialogHeader>
    //       <DialogTitle>{client ? "Edit Client" : "Add Client"}</DialogTitle>
    //     </DialogHeader>

    //     {open && (
    //       <ClientForm
    //         key={client?.id ?? "new"}
    //         client={client}
    //         groups={groups}
    //         distributors={distributors}
    //         isSubmitting={isSubmitting}
    //         onClose={onClose}
    //         onSubmit={onSubmit}
    //       />
    //     )}
    //   </DialogContent>
    // </Dialog>
    <MasterFormModal
      open={open}
      title={client ? "Edit Client" : "Add Client"}
      isSubmitting={isSubmitting}
      onClose={onClose}
    >
      <ClientForm
        key={client?.id ?? "new"}
        client={client}
        groups={groups}
        distributors={distributors}
        isSubmitting={isSubmitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </MasterFormModal>
  );
}

type ClientFormProps = Omit<ClientModalProps, "open">;

/**
 * The lists passed in contain active records only. When editing, keep the
 * client's current value selectable even if it has since been deactivated,
 * otherwise the select goes blank and the form cannot be saved.
 */
function withCurrent(
  options: SelectorOption[],
  current: (SelectorOption & { is_active: boolean }) | undefined,
): (SelectorOption & { inactive?: boolean })[] {
  if (!current || options.some((option) => option.id === current.id)) {
    return options;
  }

  return [{ id: current.id, name: current.name, inactive: true }, ...options];
}

function ClientForm({
  client,
  groups,
  distributors,
  isSubmitting = false,
  onClose,
  onSubmit,
}: ClientFormProps) {
  const [name, setName] = useState(client?.name ?? "");
  const [contact, setContact] = useState(client?.contact ?? "");
  const [shopName, setShopName] = useState(client?.shop_name ?? "");
  const [deliveryGroupId, setDeliveryGroupId] = useState<number | null>(
    client?.delivery_group_id ?? null,
  );
  const [ownerDistributorId, setOwnerDistributorId] = useState<number | null>(
    client?.owner_distributor_id ?? null,
  );
  const [isActive, setIsActive] = useState(client?.is_active ?? true);

  const isEditing = client !== null;
  const trimmedName = name.trim();
  const canSubmit =
    !!trimmedName && deliveryGroupId !== null && ownerDistributorId !== null;

  const groupOptions = withCurrent(groups, client?.delivery_group);
  const distributorOptions = withCurrent(
    distributors,
    client?.owner_distributor,
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (
      isSubmitting ||
      !trimmedName ||
      deliveryGroupId === null ||
      ownerDistributorId === null
    ) {
      return;
    }

    // null (not undefined) so a cleared field is actually cleared on edit.
    await onSubmit({
      name: trimmedName,
      contact: contact.trim() || null,
      shop_name: shopName.trim() || null,
      delivery_group_id: deliveryGroupId,
      owner_distributor_id: ownerDistributorId,
      is_active: isActive,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* <Field>
            <FieldLabel htmlFor="client-name">
              Client Name <span className="text-destructive">*</span>
            </FieldLabel> */}
      <MasterField label="Name" htmlFor="client-name" required>
        <Input
          id="client-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Enter client name"
          maxLength={100}
          required
          disabled={isSubmitting}
        />
      </MasterField>

      {/* <Field>
            <FieldLabel htmlFor="client-shop">
              Shop Name
            </FieldLabel> */}
      <MasterField label="Shop Name" htmlFor="client-shop">
        <Input
          id="client-shop"
          value={shopName}
          onChange={(event) => setShopName(event.target.value)}
          placeholder="Enter shop name"
          maxLength={100}
          disabled={isSubmitting}
        />
      </MasterField>

      {/* <Field>
            <FieldLabel htmlFor="client-contact">
              Contact
            </FieldLabel> */}
      <MasterField label="Contact" htmlFor="client-contact">
        <Input
          id="client-contact"
          value={contact}
          onChange={(event) => setContact(event.target.value)}
          placeholder="Enter contact"
          maxLength={30}
          disabled={isSubmitting}
        />
      </MasterField>

      {/* <Field>
            <FieldLabel htmlFor="client-group">
              Delivery Group <span className="text-destructive">*</span>
            </FieldLabel> */}
      <MasterDataSelector
        id="client-group"
        label="Delivery Group"
        placeholder="Select delivery group"
        value={deliveryGroupId ?? undefined}
        onChange={(value) => setDeliveryGroupId(value ?? null)}
        options={groupOptions}
        isLoading={false}
        disabled={isSubmitting}
        required
        getOptionLabel={(group) =>
          `${group.name}${group.inactive ? " (inactive)" : ""}`
        }
        getOptionValue={(group) => group.id}
      />

      {/* <Field>
            <FieldLabel htmlFor="client-distributor">
              Owner Distributor <span className="text-destructive">*</span>
            </FieldLabel> */}
      <MasterDataSelector
        id="client-distributor"
        label="Owner Distributor"
        placeholder="Select distributor"
        value={ownerDistributorId ?? undefined}
        onChange={(value) => setOwnerDistributorId(value ?? null)}
        options={distributorOptions}
        isLoading={false}
        disabled={isSubmitting}
        required
        getOptionLabel={(distributor) =>
          `${distributor.name}${distributor.inactive ? " (inactive)" : ""}`
        }
        getOptionValue={(distributor) => distributor.id}
      />

      {/* <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="client-active">
                Active
              </FieldLabel>

              <FieldDescription>
                Inactive clients are left out of the active list used for
                selection.
              </FieldDescription>
            </FieldContent>

            <Switch
              id="client-active"
              checked={isActive}
              onCheckedChange={setIsActive}
              disabled={isSubmitting}
            />
          </Field> */}
      <MasterActiveField
        id="client-active"
        checked={isActive}
        onCheckedChange={setIsActive}
        disabled={isSubmitting}
        description="Inactive clients are left out of the active list used for selection."
      />

      {/* <div className="flex justify-end gap-2 pt-2">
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
          disabled={isSubmitting || !canSubmit}
        >
          {isSubmitting
            ? "Saving..."
            : isEditing
              ? "Save Changes"
              : "Create Client"}
        </Button>
      </div> */}
      <MasterFormFooter
        isSubmitting={isSubmitting}
        canSubmit={canSubmit}
        submitLabel={isEditing ? "Save Changes" : "Create Client"}
        onCancel={onClose}
      />
    </form>
  );
}
