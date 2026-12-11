import type { FormEvent, ReactNode } from "react";
import { X } from "lucide-react";

import { Button } from "@/shared/components/ui/button";

interface MasterInlineFormProps {
  title: string;
  description?: string;
  onClose: () => void;
  /** Disables the close button while saving. */
  disabled?: boolean;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}

const panelClassName = "space-y-4 rounded-lg border p-4";

export function MasterInlineForm({
  title,
  description,
  onClose,
  disabled = false,
  onSubmit,
  children,
}: MasterInlineFormProps) {
  const header = (
    <div className="flex items-center justify-between">
      <div>
        <p className="font-medium">{title}</p>

        {description && (
          <p className="text-xs text-muted-foreground">{description}</p>
        )}
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Close form"
        onClick={onClose}
        disabled={disabled}
      >
        <X className="size-4" />
      </Button>
    </div>
  );

  if (onSubmit) {
    return (
      <form onSubmit={onSubmit} className={panelClassName}>
        {header}
        {children}
      </form>
    );
  }

  return (
    <div className={panelClassName}>
      {header}
      {children}
    </div>
  );
}
