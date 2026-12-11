import type { ReactNode } from "react";

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

interface MasterSectionProps {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function MasterSection({
  title,
  description,
  action,
  children,
  className,
}: MasterSectionProps) {
  return (
    <Card className={className}>
      <CardHeader className="border-b">
        <CardTitle className="text-lg">{title}</CardTitle>

        {description && <CardDescription>{description}</CardDescription>}

        {action && <CardAction>{action}</CardAction>}
      </CardHeader>

      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}
