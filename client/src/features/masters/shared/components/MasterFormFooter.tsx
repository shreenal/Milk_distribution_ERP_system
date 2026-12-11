import { Button } from "@/shared/components/ui/button";

interface MasterFormFooterProps {
  submitLabel: string;
  pendingLabel?: string;
  isSubmitting?: boolean;
  canSubmit?: boolean;
  onCancel: () => void;
  onSubmit?: () => void;
}

export function MasterFormFooter({
  submitLabel,
  pendingLabel = "Saving...",
  isSubmitting = false,
  canSubmit = true,
  onCancel,
  onSubmit,
}: MasterFormFooterProps) {
  return (
    <div className="flex justify-end gap-2">
      <Button
        type="button"
        variant="outline"
        onClick={onCancel}
        disabled={isSubmitting}
      >
        Cancel
      </Button>

      <Button
        type={onSubmit ? "button" : "submit"}
        onClick={onSubmit}
        disabled={isSubmitting || !canSubmit}
      >
        {isSubmitting ? pendingLabel : submitLabel}
      </Button>
    </div>
  );
}
