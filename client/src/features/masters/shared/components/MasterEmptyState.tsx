import type { ReactNode } from "react";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/shared/components/ui/empty";

interface MasterEmptyStateProps {
  title?: string;
  description?: ReactNode;
  action?: ReactNode;
}

export function MasterEmptyState({
  title,
  description,
  action,
}: MasterEmptyStateProps) {
  return (
    <Empty>
      <EmptyHeader>
        {title && <EmptyTitle>{title}</EmptyTitle>}
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>

      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}
