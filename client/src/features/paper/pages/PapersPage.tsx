import { Skeleton } from "@/shared/components/ui/skeleton";
import { useAuthStore } from "@/features/auth/store/authStore";

import MissingPaper from "../components/MissingPaper";
import PaperManagement from "../components/PaperManagement";
import PaperModules from "../components/PaperModules";
import PaperWorkflowCard from "../components/PaperWorkflowCard";
import PropagationNotice from "../components/PropagationNotice";
import RoutesCard from "../components/RoutesCard";
import { usePaperContext } from "../context/PaperContext";
import { usePaperReadiness } from "../queries/usePaperReadiness";
import { useAdminForm } from "../utils/adminForm";

// Mirrors the loaded page: status panel, then the two work groups. Width,
// padding and the page identity come from PaperLayout.
function PapersPageSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-8">
      <span className="sr-only">Loading daily paper...</span>

      <Skeleton className="h-56 rounded-xl" />

      <div className="space-y-5">
        <Skeleton className="h-6 w-24" />

        <div className="grid gap-8 md:grid-cols-2">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export default function PapersPage() {
  const {
    selectedPaper,
    selectedPaperId,
    selectedPaperWorkflow,
    selectedPaperPropagation,
    selectedSaleDate,
    current,
    isLoading,
    error,
  } = usePaperContext();

  // Finalize, reopen, revert and propagation retry / dismiss are ADMIN-only
  // on the backend, and so is generating a paper for a past date.
  const isAdmin = useAuthStore((state) => state.user?.role === "ADMIN");

  const form = useAdminForm(`${selectedPaperId}:${selectedPaper?.status}`);

  // Owned here so the status panel (result) and the module list (which module
  // needs a step) read the same check.
  const readiness = usePaperReadiness(
    selectedPaperId,
    selectedPaper?.status ?? null,
  );

  // Only the very first load replaces the page. Later actions keep it on
  // screen (controls are disabled and the header shows a spinner).
  if (current === null && error === null) {
    return <PapersPageSkeleton />;
  }

  const orderingDate = current?.dates.ordering ?? null;

  // The selected date is a past date that has no paper (a backfill target).
  const missingPastDate =
    selectedSaleDate !== null &&
    selectedPaper === null &&
    orderingDate !== null &&
    selectedSaleDate < orderingDate
      ? selectedSaleDate
      : null;

  const propagation = selectedPaperPropagation;
  const showPropagation =
    propagation !== null &&
    (propagation.status !== "COMPLETE" || propagation.dismissed > 0);

  const sheets = selectedPaper?.order_sheet ?? [];

  const noOperationCount = sheets.filter((sheet) => sheet.no_operation).length;
  const routeSummary =
    sheets.length === 0
      ? undefined
      : `${sheets.length} ${sheets.length === 1 ? "route" : "routes"}${
          noOperationCount > 0 ? `, ${noOperationCount} with no operation` : ""
        }`;

  return (
    <div className="space-y-10" aria-busy={isLoading}>
      {selectedPaper === null ? (
        <MissingPaper
          saleDate={selectedSaleDate}
          current={current}
          isAdmin={isAdmin}
        />
      ) : (
        // Everything here acts on the selected paper, in the order a person
        // needs it: where it is and what to do next, what needs attention,
        // then the work itself.
        <div className="space-y-8">
          <div className="space-y-4">
            <PaperWorkflowCard
              isAdmin={isAdmin}
              form={form}
              readiness={readiness}
            />

            {showPropagation && (
              <PropagationNotice
                propagation={propagation}
                isAdmin={isAdmin}
                form={form}
              />
            )}
          </div>

          <PaperModules
            status={selectedPaper.status}
            requiredActions={readiness.data?.requiredActions ?? []}
            sheets={sheets}
            routeSummary={routeSummary}
          />
          {sheets.length > 0 && (
            <RoutesCard
              sheets={sheets}
              canMarkNoOperation={
                selectedPaperWorkflow?.canMarkNoOperation ?? false
              }
            />
          )}
        </div>
      )}

      <PaperManagement
        current={current}
        missingPastDate={missingPastDate}
        isAdmin={isAdmin}
        showError={selectedPaper !== null || selectedSaleDate === null}
      />
    </div>
  );
}
