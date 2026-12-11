import { Save } from "lucide-react";

import { Button } from "@/shared/components/ui/button";

type ClientTraysToolbarProps = {
  isSaving?: boolean;
  disabled?: boolean;
  reconcileInactive?: boolean;
  onSave: () => void;
};

export function ClientTraysToolbar({
  isSaving = false,
  disabled = false,
  reconcileInactive = false,
  onSave,
}: ClientTraysToolbarProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <h2 className="text-base font-semibold">Client Trays</h2>

        <p className="text-sm text-muted-foreground">
          {reconcileInactive
            ? "Reconciling inactive tray types: only their returned quantities can be changed."
            : "Enter returned tray quantities for this sheet."}
        </p>
      </div>

      <Button type="button" onClick={onSave} disabled={disabled || isSaving}>
        <Save className="mr-2 size-4" />

        {isSaving
          ? "Saving..."
          : reconcileInactive
            ? "Save Reconciliation"
            : "Save Tray Returns"}
      </Button>
    </div>
  );
}
