import { Save } from "lucide-react";

import { Button } from "@/shared/components/ui/button";

type DairyTraysToolbarProps = {
  isSaving?: boolean;
  disabled?: boolean;
  reconcileInactive?: boolean;
  onSave: () => void;
};

export function DairyTraysToolbar({
  isSaving = false,
  disabled = false,
  reconcileInactive = false,
  onSave,
}: DairyTraysToolbarProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <h2 className="text-base font-semibold">Dairy Trays</h2>

        <p className="text-sm text-muted-foreground">
          {reconcileInactive
            ? "Reconcile inactive vehicle or tray returns."
            : "Enter returned tray quantities for this paper."}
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
