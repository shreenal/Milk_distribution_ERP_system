import { Badge } from "@/shared/components/ui/badge";
import { cn } from "@/lib/utils";

import type { OrderPaperStatus } from "../types/paper.types";
import { PAPER_STATUS_META } from "../utils/paperStatus";

type PaperStatusBadgeProps = {
  status: OrderPaperStatus;
  className?: string;
};

// The single way a paper status is shown, so it never appears as a raw enum.
export default function PaperStatusBadge({
  status,
  className,
}: PaperStatusBadgeProps) {
  const meta = PAPER_STATUS_META[status];
  const Icon = meta.icon;

  return (
    <Badge
      variant="secondary"
      className={cn("h-6 gap-1.5 px-2.5", meta.className, className)}
    >
      <Icon aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}
