import { Loader2 } from "lucide-react";

import { usePaperContext } from "../context/PaperContext";
import PaperStatusBadge from "./PaperStatusBadge";

// The one canonical status of the selected paper. The sentence that explains
// what the status means lives in the workflow card, not here.
export default function PaperStatus() {
  const { selectedPaper, isLoading } = usePaperContext();

  if (!selectedPaper) {
    return null;
  }

  return (
    <div className="flex items-center gap-2">
      <PaperStatusBadge status={selectedPaper.status} />

      {isLoading && (
        <>
          <Loader2
            className="size-4 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
          <span className="sr-only" role="status">
            Updating paper
          </span>
        </>
      )}
    </div>
  );
}
