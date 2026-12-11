import { Button } from "@/shared/components/ui/button";

type CollectionsToolbarProps = {
  isSavingNight: boolean;
  isSavingMorning: boolean;
  isSavingAdmin: boolean;

  canSaveNight: boolean;
  canSaveMorning: boolean;
  canSaveAdmin: boolean;

  // The admin save endpoints are ADMIN-only (CD-12.1); the workflow flag
  // alone does not know the caller's role.
  showAdminSave: boolean;

  onSaveNight: () => void;
  onSaveMorning: () => void;
  onSaveAdmin: () => void;
};

export function CollectionsToolbar({
  isSavingNight,
  isSavingMorning,
  isSavingAdmin,
  canSaveNight,
  canSaveMorning,
  canSaveAdmin,
  showAdminSave,
  onSaveNight,
  onSaveMorning,
  onSaveAdmin,
}: CollectionsToolbarProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold">Collections</h2>
        <p className="text-sm text-muted-foreground">
          Enter and save client collection details.
        </p>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          onClick={onSaveNight}
          disabled={!canSaveNight || isSavingNight}
        >
          {isSavingNight ? "Saving..." : "Save Night"}
        </Button>

        <Button
          type="button"
          onClick={onSaveMorning}
          disabled={!canSaveMorning || isSavingMorning}
        >
          {isSavingMorning ? "Saving..." : "Save Morning"}
        </Button>

        {showAdminSave && (
          <Button
            type="button"
            onClick={onSaveAdmin}
            disabled={!canSaveAdmin || isSavingAdmin}
          >
            {isSavingAdmin ? "Saving..." : "Save Admin"}
          </Button>
        )}
      </div>
    </div>
  );
}
