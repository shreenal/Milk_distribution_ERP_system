import type { ReactNode } from "react";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";

interface MasterFormModalProps {
  open: boolean;
  title: string;
  isSubmitting?: boolean;
  onClose: () => void;
  /** Extra classes for DialogContent, e.g. "sm:max-w-lg". */
  className?: string;
  children: ReactNode;
}

export function MasterFormModal({
  open,
  title,
  isSubmitting = false,
  onClose,
  className,
  children,
}: MasterFormModalProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value && !isSubmitting) {
          onClose();
        }
      }}
    >
      <DialogContent className={className}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        {/* Mounted only while open, so state is initialised once per open and
            background refetches cannot overwrite what the user is typing. */}
        {open && children}
      </DialogContent>
    </Dialog>
  );
}
