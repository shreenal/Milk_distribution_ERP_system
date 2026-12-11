import { Save } from "lucide-react";

import { Button } from "@/shared/components/ui/button";

type OrdersToolbarProps = {
  status: "DRAFT" | "NIGHT_SUBMITTED" | "REOPENED";
  // OD-3.4: before the first morning save the grid shows ORDERED values.
  isFirstMorningSave?: boolean;
  isSaving?: boolean;
  disabled?: boolean;
  onSave: () => void;
};

export function OrdersToolbar({
  status,
  isFirstMorningSave = false,
  isSaving = false,
  disabled = false,
  onSave,
}: OrdersToolbarProps) {
  // OD-2.1: a REOPENED paper allows delivery corrections only.
  const saveLabel =
    status === "DRAFT"
      ? "Save Night Orders"
      : status === "REOPENED"
        ? "Save Delivery Corrections"
        : "Save Morning Orders";

  const description =
    status === "DRAFT"
      ? "Enter the quantities each client ordered."
      : status === "REOPENED"
        ? "Correct delivered quantities on existing lines. New lines can't be added while the paper is reopened."
        : isFirstMorningSave
          ? "Enter delivered quantities. Until the first save, the grid shows the ordered quantities; saving records them as delivered."
          : "Enter the quantities delivered to each client.";

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <h2 className="text-base font-semibold">Orders</h2>

        <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>
      </div>

      <Button
        type="button"
        className="shrink-0"
        onClick={onSave}
        disabled={disabled || isSaving}
      >
        <Save className="mr-2 size-4" />
        {isSaving ? "Saving..." : saveLabel}
      </Button>
    </div>
  );
}
