import { useEffect } from "react";

import {
  DistributorTransferGrid,
  DistributorTransferToolbar,
} from "../components";

import { usePaperContext } from "@/features/paper/context";
import { useDistributorTransfer } from "../queries/useDistributorTransfer";
import { useGenerateDistributorTransfer } from "../mutations/useGenerateDistributorTransfer";
import { toast } from "@/shared/components/ui/toast";

export default function DistributorTransferPage() {
  const { selectedPaperId } = usePaperContext();
  const paperId = selectedPaperId ?? 0;

  const { data, isLoading, isError, error } = useDistributorTransfer(paperId);

  const generateTransfer = useGenerateDistributorTransfer();

  // The backend allows a manual regeneration only while the paper is
  // REOPENED, and the call must carry the token the screen loaded.
  const canGenerate =
    selectedPaperId !== null &&
    data?.paper.status === "REOPENED" &&
    !generateTransfer.isPending;

  const handleGenerate = () => {
    if (!canGenerate || !data) {
      return;
    }

    generateTransfer.mutate({
      paperId,
      expectedUpdatedAt: data.distributorTransferUpdatedAt,
    });
  };

  useEffect(() => {
    if (generateTransfer.isSuccess) {
      toast.add({
        title: "Distributor transfer generated",
        description:
          "Distributor transfer entries were generated successfully.",
        type: "success",
      });
    }
  }, [generateTransfer.isSuccess]);

  useEffect(() => {
    if (generateTransfer.isError) {
      toast.add({
        title: "Failed to generate distributor transfer",
        description:
          generateTransfer.error instanceof Error
            ? generateTransfer.error.message
            : "Please try again.",
        type: "error",
      });
    }
  }, [generateTransfer.isError, generateTransfer.error]);

  if (selectedPaperId === null) {
    return (
      <div className="py-12 text-center text-sm text-destructive">
        No paper selected. Please select a paper to view distributor transfers.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        Loading distributor transfers...
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="py-12 text-center">
        <div className="mb-2 text-sm text-destructive">
          Failed to load distributor transfers.
        </div>

        {error instanceof Error && (
          <div className="text-xs text-muted-foreground">{error.message}</div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <DistributorTransferToolbar
        isGenerating={generateTransfer.isPending}
        disabled={!canGenerate}
        onGenerate={handleGenerate}
      />

      {data.paper.status !== "REOPENED" && (
        <p className="text-sm text-muted-foreground">
          Transfers are generated automatically at finalize. A manual
          regeneration is available only while the paper is reopened (current
          status: {data.paper.status}).
        </p>
      )}

      <section className="space-y-8">
        {data.transfers.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            No distributor transfers to display.
          </div>
        ) : (
          data.transfers.map((transfer, index) => (
            <div
              key={`${transfer.supplierDistributor.id}-${transfer.ownerDistributor.id}-${transfer.brand.id}-${transfer.productGroup.id}-${index}`}
              className="space-y-4"
            >
              <div>
                <h3 className="text-sm font-semibold">
                  {transfer.supplierDistributor.name}
                  {" → "}
                  {transfer.ownerDistributor.name}
                </h3>

                <p className="text-sm text-muted-foreground">
                  {transfer.brand.name}
                  {" · "}
                  {transfer.productGroup.name}
                </p>
              </div>

              <DistributorTransferGrid
                columns={transfer.columns}
                rows={transfer.rows}
              />
            </div>
          ))
        )}
      </section>
    </div>
  );
}
