import { RefreshCw } from "lucide-react";

import { Button } from "@/shared/components/ui/button";

type DistributorTransferToolbarProps = {
  isGenerating?: boolean;
  disabled?: boolean;
  onGenerate: () => void;
};

export function DistributorTransferToolbar({
  isGenerating = false,
  disabled = false,
  onGenerate,
}: DistributorTransferToolbarProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <h2 className="text-base font-semibold">Distributor Transfer</h2>

        <p className="text-sm text-muted-foreground">
          Review distributor transfer quantities for this paper.
        </p>
      </div>

      <Button
        type="button"
        onClick={onGenerate}
        disabled={disabled || isGenerating}
        title={
          disabled
            ? "Transfers can only be regenerated while the paper is REOPENED"
            : undefined
        }
      >
        <RefreshCw className="mr-2 size-4" />

        {isGenerating ? "Generating..." : "Generate Transfers"}
      </Button>
    </div>
  );
}
