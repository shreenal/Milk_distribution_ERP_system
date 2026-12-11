import { Button } from "@/shared/components/ui/button";

type VehicleAllocationToolbarProps = {
  isSaving: boolean;
  canSave: boolean;
  hasUnsavedChanges: boolean;
  onSave: () => void;
  onDiscard: () => void;
};

export function VehicleAllocationToolbar({
  isSaving,
  canSave,
  hasUnsavedChanges,
  onSave,
  onDiscard,
}: VehicleAllocationToolbarProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold">Vehicle Allocation</h2>
        <p className="text-sm text-muted-foreground">
          Assign distributors to vehicles and allocate product quantities.
        </p>
      </div>

      <div className="flex gap-2">
        {hasUnsavedChanges && (
          <Button
            type="button"
            variant="outline"
            onClick={onDiscard}
            disabled={isSaving}
          >
            Discard changes
          </Button>
        )}

        <Button type="button" onClick={onSave} disabled={!canSave || isSaving}>
          {isSaving ? "Saving..." : "Save Allocation"}
        </Button>
      </div>
    </div>
  );
}
