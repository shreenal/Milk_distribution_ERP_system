import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { paperApi } from "../api/paper.api";
import { getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";
import { extractErrorMessage, nullIfNotFound } from "../utils/error";

import type {
  CurrentPapersResponse,
  PaperDetail,
  PaperResponse,
  PaperSummary,
  PaperWorkflow,
  PropagationSummary,
} from "../types/paper.types";

// Warnings a paper was finalized through (PA-8.9). Tied to the paper so they
// are never shown on another one.
export type FinalizeWarnings = {
  paperId: number;
  warnings: string[];
};

// Where on the Daily Paper page an error belongs, so it can be shown next to
// the control that caused it instead of in one banner at the top.
export type PaperErrorScope =
  | "page" // loading / selecting papers
  | "workflow" // submit, finalize, reopen, revert
  | "routes" // route "no operation" switches
  | "propagation" // retry / dismiss tray propagation
  | "create"; // generate / backfill a paper

export type PaperContextValue = {
  // Most recent page of papers only (newest first). Not used for lookups.
  papers: PaperSummary[];

  selectedPaper: PaperDetail | null;
  selectedPaperId: number | null;
  selectedPaperWorkflow: PaperWorkflow | null;
  selectedPaperPropagation: PropagationSummary | null;
  // PA-5.10: why finalize would be refused because of the previous paper.
  selectedPaperBlockedBy: string | null;
  selectedSaleDate: string | null;
  selectedSheetId: number | null;

  // PA-5.1: the delivery (today) and ordering (tomorrow) papers, by name.
  // `null` until the first load completes.
  current: CurrentPapersResponse | null;

  // Set by the last finalize of the selected paper, if it had any.
  finalizeWarnings: FinalizeWarnings | null;

  isLoading: boolean;
  // True while a no-operation switch is being saved (PA-17). Kept apart from
  // `isLoading` so toggling a route does not blank the whole page.
  isUpdatingSheets: boolean;
  // May be multi-line: a message followed by one "• detail" line per problem.
  error: string | null;
  // Which part of the page `error` belongs to. `null` whenever `error` is.
  errorScope: PaperErrorScope | null;

  selectDate: (date: string) => Promise<void>;
  selectSheet: (sheetId: number) => void;

  // No arguments: the server generates the ordering paper (PA-4). With
  // `date` + `reason`: an ADMIN backfill of a past paper (PA-4.8). Resolves
  // to true when the paper was created or returned.
  createPaper: (date?: string, reason?: string) => Promise<boolean>;
  submitNight: () => Promise<void>;
  submitMorning: () => Promise<void>;
  finalizePaper: () => Promise<void>;
  // The actions below that take a reason resolve to true on success, so the
  // caller can close its form.
  reopenPaper: (reason: string) => Promise<boolean>;
  revertMorning: (reason: string) => Promise<boolean>;
  setSheetsNoOperation: (
    sheetIds: number[],
    noOperation: boolean,
  ) => Promise<void>;
  retryPropagation: () => Promise<void>;
  dismissPropagation: (reason: string) => Promise<boolean>;
  // PA-4.11: resolves to the number of routes added, or null on failure.
  syncSheets: () => Promise<number | null>;
  // PA-21: remove an empty DRAFT paper. Resolves to true on success.
  voidPaper: (reason: string) => Promise<boolean>;
  refreshPaper: () => Promise<void>;
  refreshPapers: () => Promise<void>;
};

const PaperContext = createContext<PaperContextValue | null>(null);

type PaperProviderProps = {
  children: ReactNode;
};

const PROPAGATION_POLL_MS = 5000;

export function PaperProvider({ children }: PaperProviderProps) {
  const [papers, setPapers] = useState<PaperSummary[]>([]);

  const [selectedPaper, setSelectedPaper] = useState<PaperDetail | null>(null);

  const [selectedPaperId, setSelectedPaperId] = useState<number | null>(null);

  const [selectedPaperWorkflow, setSelectedPaperWorkflow] =
    useState<PaperWorkflow | null>(null);

  const [selectedPaperPropagation, setSelectedPaperPropagation] =
    useState<PropagationSummary | null>(null);

  const [selectedPaperBlockedBy, setSelectedPaperBlockedBy] = useState<
    string | null
  >(null);

  const [selectedSaleDate, setSelectedSaleDate] = useState<string | null>(null);

  const [selectedSheetId, setSelectedSheetId] = useState<number | null>(null);

  const [current, setCurrent] = useState<CurrentPapersResponse | null>(null);

  const [finalizeWarnings, setFinalizeWarnings] =
    useState<FinalizeWarnings | null>(null);

  const [isLoading, setIsLoading] = useState(false);

  const [isUpdatingSheets, setIsUpdatingSheets] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const [errorScope, setErrorScope] = useState<PaperErrorScope | null>(null);

  const fail = useCallback((scope: PaperErrorScope, message: string) => {
    setError(message);
    setErrorScope(scope);
  }, []);

  const showPaper = useCallback((data: PaperResponse) => {
    setSelectedPaperId(data.paper.id);
    setSelectedPaper(data.paper);
    setSelectedPaperWorkflow(data.workflow);
    setSelectedPaperPropagation(data.propagation);
    setSelectedPaperBlockedBy(data.blockedBy);
    setSelectedSaleDate(data.paper.sale_date.slice(0, 10));

    // Keep the current sheet when it belongs to this paper, else the first.
    setSelectedSheetId((currentSheetId) => {
      const sheets = data.paper.order_sheet;

      return sheets.some((sheet) => sheet.id === currentSheetId)
        ? currentSheetId
        : sheets.length > 0
          ? sheets[0].id
          : null;
    });
  }, []);

  const showNoPaper = useCallback((date: string | null) => {
    setSelectedSaleDate(date);
    setSelectedPaper(null);
    setSelectedPaperId(null);
    setSelectedPaperWorkflow(null);
    setSelectedPaperPropagation(null);
    setSelectedPaperBlockedBy(null);
    setSelectedSheetId(null);
  }, []);

  // PA-5.1 / PA-16: the `current` flags are the real ones, so they are
  // reloaded after every status change. A failure here is only logged: the
  // action itself already succeeded.
  const refreshCurrent = useCallback(async () => {
    try {
      setCurrent(await paperApi.getCurrent());
    } catch (err) {
      // The action that caused this reload already succeeded, so say that the
      // header may be stale instead of failing silently.
      toast.add({
        type: "error",
        title: "Could not refresh the paper status",
        description: extractErrorMessage(
          err,
          "The today / tomorrow flags may be out of date.",
        ),
      });
    }
  }, []);

  // PA-11.7: a write answers with the whole paper, so it replaces the
  // selection and its row in the list directly. Only `current` is reloaded.
  const applyWrite = useCallback(
    async (data: PaperResponse) => {
      showPaper(data);
      setPapers((list) =>
        list.map((p) => (p.id === data.paper.id ? data.paper : p)),
      );
      await refreshCurrent();
    },
    [showPaper, refreshCurrent],
  );

  // PA-16.2 / PA-16.9: a 409 means another user (or an earlier click) changed
  // the paper. Reload it and `current` without clearing the error message the
  // caller just set.
  const syncAfterConflict = useCallback(
    async (error: unknown, paperId: number | null) => {
      if (getApiErrorStatus(error) !== 409 || paperId === null) {
        return;
      }

      try {
        const [paperData, currentData] = await Promise.all([
          paperApi.getById(paperId),
          paperApi.getCurrent(),
        ]);

        showPaper(paperData);
        setCurrent(currentData);
      } catch (reloadError) {
        toast.add({
          type: "error",
          title: "Could not reload the paper",
          description: extractErrorMessage(
            reloadError,
            "Reload the page to see the latest data.",
          ),
        });
      }
    },
    [showPaper],
  );

  const refreshPapers = useCallback(async () => {
    try {
      setError(null);
      setIsLoading(true);

      const data = await paperApi.getAll();

      setPapers(data.items.map((item) => item.paper));
    } catch (err) {
      fail("page", extractErrorMessage(err, "Failed to load papers"));
    } finally {
      setIsLoading(false);
    }
  }, [fail]);

  const refreshPaper = useCallback(async () => {
    if (selectedPaperId === null) {
      return;
    }

    try {
      setError(null);
      setIsLoading(true);

      showPaper(await paperApi.getById(selectedPaperId));
    } catch (err) {
      fail("page", extractErrorMessage(err, "Failed to load paper"));
    } finally {
      setIsLoading(false);
    }
  }, [selectedPaperId, showPaper, fail]);

  const selectDate = useCallback(
    async (date: string) => {
      setError(null);

      if (date === selectedSaleDate && selectedPaperId !== null) {
        return;
      }

      try {
        setIsLoading(true);

        // Look the date up on the server: the paper list is paginated, so
        // "not in the list" does not mean "does not exist".
        const data = await nullIfNotFound(paperApi.getByDate(date));

        if (data === null) {
          showNoPaper(date);
          return;
        }

        showPaper(data);
      } catch (err) {
        fail("page", extractErrorMessage(err, "Failed to load paper"));
      } finally {
        setIsLoading(false);
      }
    },
    [selectedSaleDate, selectedPaperId, showPaper, showNoPaper, fail],
  );

  const createPaper = useCallback(
    async (date?: string, reason?: string): Promise<boolean> => {
      try {
        setError(null);
        setIsLoading(true);

        const result = await paperApi.generate(
          date === undefined ? undefined : { date, reason },
        );

        // A new paper changes the list order and which of the current
        // papers exist, so reload both rather than patching them.
        const [papersData, currentData] = await Promise.all([
          paperApi.getAll(),
          paperApi.getCurrent(),
        ]);

        setPapers(papersData.items.map((item) => item.paper));
        setCurrent(currentData);
        showPaper(result);

        return true;
      } catch (err) {
        fail("create", extractErrorMessage(err, "Failed to create paper"));

        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [showPaper, fail],
  );

  const selectSheet = useCallback((sheetId: number) => {
    setSelectedSheetId(sheetId);
  }, []);

  useEffect(() => {
    async function initialize() {
      try {
        setError(null);
        setIsLoading(true);

        const [papersData, currentData] = await Promise.all([
          paperApi.getAll(),
          // Never 404s: a missing paper is `null` inside the response.
          paperApi.getCurrent(),
        ]);

        setPapers(papersData.items.map((item) => item.paper));
        setCurrent(currentData);

        // The paper being completed today first, else the one being
        // ordered. With neither, point at the date a generate would create.
        const initial = currentData.delivery ?? currentData.ordering;

        if (initial) {
          showPaper(initial);
        } else {
          showNoPaper(currentData.dates.ordering);
        }
      } catch (err) {
        fail("page", extractErrorMessage(err, "Failed to initialize papers"));
      } finally {
        setIsLoading(false);
      }
    }

    void initialize();
  }, [showPaper, showNoPaper, fail]);

  // Finalize / reopen start background tray propagation. Follow it until it
  // is no longer in progress.
  const propagationStatus = selectedPaperPropagation?.status;

  useEffect(() => {
    if (selectedPaperId === null || propagationStatus !== "IN_PROGRESS") {
      return;
    }

    let cancelled = false;

    const timer = setInterval(async () => {
      try {
        const summary = await paperApi.getPropagation(selectedPaperId);

        if (!cancelled) {
          setSelectedPaperPropagation(summary);
        }
      } catch (err) {
        // A background poll runs every 5 s; logging only, no toast.
        console.error(err);
      }
    }, PROPAGATION_POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [selectedPaperId, propagationStatus]);

  const submitNight = useCallback(async () => {
    if (selectedPaperId === null) {
      return;
    }

    try {
      setError(null);
      setIsLoading(true);

      await applyWrite(await paperApi.submitNight(selectedPaperId));
    } catch (err) {
      fail(
        "workflow",
        extractErrorMessage(err, "Failed to submit night operations"),
      );
      await syncAfterConflict(err, selectedPaperId);
    } finally {
      setIsLoading(false);
    }
  }, [selectedPaperId, applyWrite, syncAfterConflict, fail]);

  const submitMorning = useCallback(async () => {
    if (selectedPaperId === null) {
      return;
    }

    try {
      setError(null);
      setIsLoading(true);

      await applyWrite(await paperApi.submitMorning(selectedPaperId));
    } catch (err) {
      fail(
        "workflow",
        extractErrorMessage(err, "Failed to submit morning operations"),
      );
      await syncAfterConflict(err, selectedPaperId);
    } finally {
      setIsLoading(false);
    }
  }, [selectedPaperId, applyWrite, syncAfterConflict, fail]);

  const finalizePaper = useCallback(async () => {
    if (selectedPaperId === null) {
      return;
    }

    try {
      setError(null);
      setIsLoading(true);

      const result = await paperApi.finalize(
        selectedPaperId,
        selectedPaper?.status,
      );

      // PA-8.9: keep the warnings the admin finalized through.
      setFinalizeWarnings(
        result.warnings.length > 0
          ? { paperId: selectedPaperId, warnings: result.warnings }
          : null,
      );

      await applyWrite(result);
    } catch (err) {
      fail("workflow", extractErrorMessage(err, "Failed to finalize paper"));
      await syncAfterConflict(err, selectedPaperId);
    } finally {
      setIsLoading(false);
    }
  }, [
    selectedPaperId,
    selectedPaper?.status,
    applyWrite,
    syncAfterConflict,
    fail,
  ]);

  const reopenPaper = useCallback(
    async (reason: string): Promise<boolean> => {
      if (selectedPaperId === null) {
        return false;
      }

      try {
        setError(null);
        setIsLoading(true);

        setFinalizeWarnings(null);

        await applyWrite(
          await paperApi.reopen(selectedPaperId, reason, selectedPaper?.status),
        );

        return true;
      } catch (err) {
        fail("workflow", extractErrorMessage(err, "Failed to reopen paper"));
        await syncAfterConflict(err, selectedPaperId);

        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [
      selectedPaperId,
      selectedPaper?.status,
      applyWrite,
      syncAfterConflict,
      fail,
    ],
  );

  // PA-18: ADMIN steps MORNING_SUBMITTED back to NIGHT_SUBMITTED.
  const revertMorning = useCallback(
    async (reason: string): Promise<boolean> => {
      if (selectedPaperId === null) {
        return false;
      }

      try {
        setError(null);
        setIsLoading(true);

        await applyWrite(await paperApi.revertMorning(selectedPaperId, reason));

        return true;
      } catch (err) {
        fail(
          "workflow",
          extractErrorMessage(err, "Failed to revert morning submission"),
        );
        await syncAfterConflict(err, selectedPaperId);

        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [selectedPaperId, applyWrite, syncAfterConflict, fail],
  );

  // PA-17: the response is the whole paper again, so it replaces the
  // selection directly (no extra GET).
  const setSheetsNoOperation = useCallback(
    async (sheetIds: number[], noOperation: boolean) => {
      if (selectedPaperId === null) {
        return;
      }

      try {
        setError(null);
        setIsUpdatingSheets(true);

        await applyWrite(
          await paperApi.setSheetsNoOperation(selectedPaperId, {
            sheetIds,
            noOperation,
          }),
        );
      } catch (err) {
        fail(
          "routes",
          extractErrorMessage(err, "Failed to update route operation"),
        );
        await syncAfterConflict(err, selectedPaperId);
      } finally {
        setIsUpdatingSheets(false);
      }
    },
    [selectedPaperId, applyWrite, syncAfterConflict, fail],
  );

  const retryPropagation = useCallback(async () => {
    if (selectedPaperId === null) {
      return;
    }

    try {
      setError(null);
      setIsLoading(true);

      const result = await paperApi.retryPropagation(selectedPaperId);

      setSelectedPaperPropagation(result.propagation);
    } catch (err) {
      fail(
        "propagation",
        extractErrorMessage(err, "Failed to retry propagation"),
      );
      await syncAfterConflict(err, selectedPaperId);
    } finally {
      setIsLoading(false);
    }
  }, [selectedPaperId, syncAfterConflict, fail]);

  // PA-10.6: give up on FAILED propagation (kept as DISMISSED).
  const dismissPropagation = useCallback(
    async (reason: string): Promise<boolean> => {
      if (selectedPaperId === null) {
        return false;
      }

      try {
        setError(null);
        setIsLoading(true);

        const result = await paperApi.dismissPropagation(
          selectedPaperId,
          reason,
        );
        setSelectedPaperPropagation(result.propagation);

        return true;
      } catch (err) {
        fail(
          "propagation",
          extractErrorMessage(err, "Failed to dismiss propagation"),
        );
        await syncAfterConflict(err, selectedPaperId);

        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [selectedPaperId, syncAfterConflict, fail],
  );
  // PA-4.11: add a route for every active group that has none (DRAFT only).
  const syncSheets = useCallback(async (): Promise<number | null> => {
    if (selectedPaperId === null) {
      return null;
    }

    try {
      setError(null);
      setIsUpdatingSheets(true);

      const result = await paperApi.syncSheets(selectedPaperId);

      await applyWrite(result);

      return result.sheetsAdded;
    } catch (err) {
      fail("routes", extractErrorMessage(err, "Failed to add routes"));
      await syncAfterConflict(err, selectedPaperId);

      return null;
    } finally {
      setIsUpdatingSheets(false);
    }
  }, [selectedPaperId, applyWrite, syncAfterConflict, fail]);

  // PA-21: remove an empty DRAFT paper. The date has no paper afterwards, so
  // the screen falls back to the "no paper" state for it.
  const voidPaper = useCallback(
    async (reason: string): Promise<boolean> => {
      if (selectedPaperId === null) {
        return false;
      }

      try {
        setError(null);
        setIsLoading(true);

        const result = await paperApi.voidPaper(selectedPaperId, reason);

        setFinalizeWarnings(null);
        showNoPaper(result.saleDate);

        await refreshPapers();
        await refreshCurrent();

        return true;
      } catch (err) {
        fail("workflow", extractErrorMessage(err, "Failed to void paper"));
        await syncAfterConflict(err, selectedPaperId);

        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [
      selectedPaperId,
      showNoPaper,
      refreshPapers,
      refreshCurrent,
      syncAfterConflict,
      fail,
    ],
  );

  // Memoised: the provider used to rebuild this object on every render, which
  // made all
  // 22 callbacks below pointless. Now a consumer re-renders only when a field
  // it actually reads changes.
  const value = useMemo<PaperContextValue>(
    () => ({
      papers,

      selectedPaper,
      selectedPaperId,
      selectedPaperWorkflow,
      selectedPaperPropagation,
      selectedPaperBlockedBy,
      selectedSaleDate,
      selectedSheetId,

      current,
      finalizeWarnings,

      isLoading,
      isUpdatingSheets,
      error,
      errorScope,

      selectDate,
      selectSheet,
      createPaper,

      submitNight,
      submitMorning,
      finalizePaper,
      reopenPaper,
      revertMorning,
      setSheetsNoOperation,
      retryPropagation,
      dismissPropagation,
      syncSheets,
      voidPaper,

      refreshPaper,
      refreshPapers,
    }),
    [
      papers,
      selectedPaper,
      selectedPaperId,
      selectedPaperWorkflow,
      selectedPaperPropagation,
      selectedPaperBlockedBy,
      selectedSaleDate,
      selectedSheetId,
      current,
      finalizeWarnings,
      isLoading,
      isUpdatingSheets,
      error,
      errorScope,
      selectDate,
      selectSheet,
      createPaper,
      submitNight,
      submitMorning,
      finalizePaper,
      reopenPaper,
      revertMorning,
      setSheetsNoOperation,
      retryPropagation,
      dismissPropagation,
      syncSheets,
      voidPaper,
      refreshPaper,
      refreshPapers,
    ],
  );

  return (
    <PaperContext.Provider value={value}>{children}</PaperContext.Provider>
  );
}

export function usePaperContext(): PaperContextValue {
  const context = useContext(PaperContext);

  if (context === null) {
    throw new Error("usePaperContext must be used inside PaperProvider");
  }

  return context;
}
