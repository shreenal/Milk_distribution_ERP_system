import { AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { MasterStatusBadge } from "../../shared/components";

import type {
  ProductConfiguration,
  ConfigurationStatus,
} from "../types/products.types";

interface ConfigurationStatusBadgeProps {
  configuration: ProductConfiguration;
  showDetails?: boolean;
}

const statusConfig: Record<
  ConfigurationStatus,
  {
    variant: "default" | "secondary" | "destructive";
    icon: typeof CheckCircle2;
    label: string;
    description: string;
  }
> = {
  READY: {
    variant: "default",
    icon: CheckCircle2,
    label: "Configured",
    description: "Product is ready for use",
  },

  PARTIAL: {
    variant: "secondary",
    icon: Clock,
    label: "Incomplete",
    description: "Missing some configuration",
  },

  UNCONFIGURED: {
    variant: "destructive",
    icon: AlertCircle,
    label: "Not Configured",
    description: "Configuration needed",
  },
};

export function ConfigurationStatusBadge({
  configuration,
  showDetails = false,
}: ConfigurationStatusBadgeProps) {
  const status = configuration.configurationStatus;

  const config = statusConfig[status.status];
  const Icon = config.icon;

  return (
    <div className="space-y-1">
      <MasterStatusBadge
        variant={config.variant}
        label={config.label}
        icon={<Icon />}
      />

      {showDetails && status.issues.length > 0 && (
        <div className="mt-2 space-y-1 border-l-2 border-current pl-2 text-xs text-muted-foreground">
          {status.issues.map((issue: string, index: number) => (
            <p key={`${issue}-${index}`}>{issue}</p>
          ))}
        </div>
      )}
    </div>
  );
}
