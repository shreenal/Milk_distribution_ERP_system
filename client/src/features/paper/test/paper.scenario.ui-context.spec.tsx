// @vitest-environment jsdom
/**
 * Paper UI: PaperContext behaviour.
 * Scenarios: P-FE-1, P-FE-4, P-FE-5, P-FE-6, P-FE-7, P-FE-8, P-FE-9, P-FE-10, P-FE-11, P-FE-13   (spec: PA-5.1, PA-8.9,
 * PA-10.6, PA-16, PA-17.5)
 *
 * The real PaperProvider runs with only the network module (paperApi) replaced.
 * Revision 4: a write answers with the whole paper view (PA-11.7), so the context applies it instead of refetching;
 * finalize / reopen send the status on screen (PA-11.8); retry / dismiss take the new summary from their answer.
 */
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from "vitest";

import { paperApi } from "../api/paper.api";
import {
  PaperProvider,
  usePaperContext,
  type PaperContextValue,
} from "../context/PaperContext";
import {
  DATES,
  currentResponse,
  emptyPropagation,
  finalizeResult,
  generateResult,
  paperDetail,
  listResponse,
  paperApiError,
  paperResponse,
  reopenResult,
  sheet,
} from "./paper-ui.harness";

vi.mock("../api/paper.api", () => ({
  paperApi: {
    getAll: vi.fn(),
    getCurrent: vi.fn(),
    getById: vi.fn(),
    getByDate: vi.fn(),
    generate: vi.fn(),
    submitNight: vi.fn(),
    submitMorning: vi.fn(),
    finalize: vi.fn(),
    reopen: vi.fn(),
    revertMorning: vi.fn(),
    setSheetsNoOperation: vi.fn(),
    getPropagation: vi.fn(),
    retryPropagation: vi.fn(),
    dismissPropagation: vi.fn(),
    syncSheets: vi.fn(),
    voidPaper: vi.fn(),
  },
}));

const api = vi.mocked(paperApi);

const initialCurrent = () =>
  currentResponse({
    delivery: paperResponse({ id: 7, status: "NIGHT_SUBMITTED" }),
    ordering: paperResponse({
      id: 8,
      status: "DRAFT",
      saleDate: DATES.ordering,
    }),
  });

async function mount(current = initialCurrent(), list = listResponse([])) {
  api.getCurrent.mockResolvedValue(current);
  api.getAll.mockResolvedValue(list);
  const hook = renderHook(() => usePaperContext(), { wrapper: PaperProvider });
  await waitFor(() => {
    expect(hook.result.current.current).not.toBeNull();
    expect(hook.result.current.isLoading).toBe(false);
  });
  return hook;
}

const run = (
  hook: { result: { current: PaperContextValue } },
  fn: (c: PaperContextValue) => Promise<unknown>,
) =>
  act(async () => {
    await fn(hook.result.current);
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// ---------------------------------------------------------------------------
describe("P-FE-1 initial selection", () => {
  it("P-FE-1a delivery and ordering exist: the delivery paper is shown", async () => {
    const { result } = await mount();
    expect(result.current.selectedPaperId).toBe(7);
    expect(result.current.selectedSaleDate).toBe(DATES.delivery);
    expect(result.current.current?.dates).toEqual(DATES);
  });

  it("P-FE-1b no delivery paper: the ordering paper is shown", async () => {
    const { result } = await mount(
      currentResponse({
        delivery: null,
        ordering: paperResponse({ id: 8, saleDate: DATES.ordering }),
      }),
    );
    expect(result.current.selectedPaperId).toBe(8);
    expect(result.current.selectedSaleDate).toBe(DATES.ordering);
  });

  it("P-FE-1c neither exists: no paper, pointing at the ordering date", async () => {
    const { result } = await mount(
      currentResponse({ delivery: null, ordering: null }),
    );
    expect(result.current.selectedPaper).toBeNull();
    expect(result.current.selectedPaperId).toBeNull();
    expect(result.current.selectedSaleDate).toBe(DATES.ordering);
  });
});

// ---------------------------------------------------------------------------
describe("P-FE-4 generate", () => {
  it("P-FE-4a no arguments: generate is called with no body; the paper comes from its answer (no extra GET), list and current are reloaded", async () => {
    const { result } = await mount(
      currentResponse({ delivery: paperResponse({ id: 7 }), ordering: null }),
    );
    const created = generateResult({ id: 8, saleDate: DATES.ordering });
    api.generate.mockResolvedValue(created);
    api.getCurrent.mockResolvedValue(
      currentResponse({
        delivery: paperResponse({ id: 7 }),
        ordering: created,
      }),
    );

    let ok: boolean | undefined;
    await run({ result }, async (c) => {
      ok = await c.createPaper();
    });

    expect(ok).toBe(true);
    expect(api.generate).toHaveBeenCalledWith(undefined);
    expect(api.getById).not.toHaveBeenCalled();
    expect(api.getAll).toHaveBeenCalledTimes(2);
    expect(api.getCurrent).toHaveBeenCalledTimes(2);
    expect(result.current.selectedPaperId).toBe(8);
    expect(result.current.current?.ordering?.paper.id).toBe(8);
  });

  it("P-FE-4b with date and reason (backfill): both are sent", async () => {
    const { result } = await mount();
    const created = paperResponse({ id: 9, saleDate: "2097-03-05" });
    api.generate.mockResolvedValue(
      generateResult({ id: 9, saleDate: "2097-03-05" }),
    );
    api.getById.mockResolvedValue(created);
    await run({ result }, (c) => c.createPaper("2097-03-05", "missed"));
    expect(api.generate).toHaveBeenCalledWith({
      date: "2097-03-05",
      reason: "missed",
    });
    expect(result.current.selectedPaperId).toBe(9);
  });

  it("P-FE-4c a failure resolves false and shows the message", async () => {
    const { result } = await mount();
    api.generate.mockRejectedValue(
      paperApiError(
        403,
        "Only an administrator can generate a paper for a past date",
      ),
    );
    let ok: boolean | undefined;
    await run({ result }, async (c) => {
      ok = await c.createPaper("2097-03-05", "missed");
    });
    expect(ok).toBe(false);
    expect(result.current.error).toBe(
      "Only an administrator can generate a paper for a past date",
    );
  });
});

// ---------------------------------------------------------------------------
describe("P-FE-5 finalize warnings", () => {
  it("P-FE-5 warnings are kept tied to the paper id, replaced by a clean finalize, cleared by reopen", async () => {
    const { result } = await mount();
    api.getCurrent.mockResolvedValue(
      currentResponse({
        delivery: paperResponse({ id: 7, status: "FINALIZED" }),
        ordering: null,
      }),
    );

    api.finalize.mockResolvedValue(
      finalizeResult({
        id: 7,
        warnings: ["Cash settlement: Route A cash mismatch"],
      }),
    );
    await run({ result }, (c) => c.finalizePaper());
    expect(result.current.finalizeWarnings).toEqual({
      paperId: 7,
      warnings: ["Cash settlement: Route A cash mismatch"],
    });

    api.reopen.mockResolvedValue(reopenResult({ id: 7 }));
    await run({ result }, (c) => c.reopenPaper("fix"));
    expect(result.current.finalizeWarnings).toBeNull();

    api.finalize.mockResolvedValue(finalizeResult({ id: 7 }));
    await run({ result }, (c) => c.finalizePaper());
    expect(result.current.finalizeWarnings).toBeNull();
    expect(api.getById).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
describe("P-FE-6 propagation polling", () => {
  const flush = async () => {
    for (let i = 0; i < 5; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
    }
  };

  it.each(["COMPLETE", "FAILED"] as const)(
    "P-FE-6 IN_PROGRESS is polled every 5 s and polling stops at %s",
    async (final) => {
      vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
      api.getCurrent.mockResolvedValue(
        currentResponse({
          delivery: paperResponse({
            id: 7,
            status: "FINALIZED",
            propagation: { status: "IN_PROGRESS", pending: 2 },
          }),
        }),
      );
      api.getAll.mockResolvedValue(listResponse([]));
      const { result } = renderHook(() => usePaperContext(), {
        wrapper: PaperProvider,
      });
      await flush();
      expect(result.current.selectedPaperPropagation?.status).toBe(
        "IN_PROGRESS",
      );

      api.getPropagation
        .mockResolvedValueOnce({
          ...emptyPropagation,
          status: "IN_PROGRESS",
          pending: 1,
        })
        .mockResolvedValueOnce({
          ...emptyPropagation,
          status: final,
          failed: final === "FAILED" ? 1 : 0,
          failures:
            final === "FAILED"
              ? [
                  {
                    id: 1,
                    type: "CLIENT_TRAYS_FORWARD",
                    attempts: 5,
                    last_error: "boom",
                    updated_at: "2097-03-10T00:00:00Z",
                  },
                ]
              : [],
        });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(4999);
      });
      expect(api.getPropagation).not.toHaveBeenCalled();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
      expect(api.getPropagation).toHaveBeenCalledTimes(1);
      expect(api.getPropagation).toHaveBeenCalledWith(7);
      expect(result.current.selectedPaperPropagation).toMatchObject({
        status: "IN_PROGRESS",
        pending: 1,
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
      });
      expect(api.getPropagation).toHaveBeenCalledTimes(2);
      expect(result.current.selectedPaperPropagation?.status).toBe(final);
      if (final === "FAILED")
        expect(
          result.current.selectedPaperPropagation?.failures[0].last_error,
        ).toBe("boom");

      await act(async () => {
        await vi.advanceTimersByTimeAsync(30000);
      });
      expect(api.getPropagation).toHaveBeenCalledTimes(2);
    },
  );
});

// ---------------------------------------------------------------------------
describe("P-FE-7 / P-FE-9 error messages", () => {
  it("P-FE-7 a 400 with details[]: the message is followed by one bullet line per problem, none dropped", async () => {
    const { result } = await mount();
    api.submitNight.mockRejectedValue(
      paperApiError(400, "Night submission is not ready", [
        'Sheet "A": No orders',
        "Vehicle: required 10, allocated 0",
        "Third problem",
      ]),
    );
    await run({ result }, (c) => c.submitNight());
    expect(result.current.error).toBe(
      'Night submission is not ready\n• Sheet "A": No orders\n• Vehicle: required 10, allocated 0\n• Third problem',
    );
  });

  it("P-FE-7 a 400 without details[] shows the message alone", async () => {
    const { result } = await mount();
    api.submitNight.mockRejectedValue(
      paperApiError(400, "Cannot transition from DRAFT to FINALIZED"),
    );
    await run({ result }, (c) => c.submitNight());
    expect(result.current.error).toBe(
      "Cannot transition from DRAFT to FINALIZED",
    );
  });

  it("P-FE-9 a 429 shows the 'Too many requests' message and does not reload", async () => {
    const { result } = await mount();
    api.submitNight.mockRejectedValue(
      paperApiError(429, "ThrottlerException: Too Many Requests"),
    );
    await run({ result }, (c) => c.submitNight());
    expect(result.current.error).toBe(
      "Too many requests. Please wait a moment and try again.",
    );
    expect(api.getById).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
type Action = {
  name: string;
  call: (c: PaperContextValue) => Promise<unknown>;
  fn: () => Mock;
  statusAction: boolean;
};
const ACTIONS: Action[] = [
  {
    name: "submitNight",
    call: (c) => c.submitNight(),
    fn: () => api.submitNight as unknown as Mock,
    statusAction: true,
  },
  {
    name: "submitMorning",
    call: (c) => c.submitMorning(),
    fn: () => api.submitMorning as unknown as Mock,
    statusAction: true,
  },
  {
    name: "finalizePaper",
    call: (c) => c.finalizePaper(),
    fn: () => api.finalize as unknown as Mock,
    statusAction: true,
  },
  {
    name: "reopenPaper",
    call: (c) => c.reopenPaper("fix"),
    fn: () => api.reopen as unknown as Mock,
    statusAction: true,
  },
  {
    name: "revertMorning",
    call: (c) => c.revertMorning("fix"),
    fn: () => api.revertMorning as unknown as Mock,
    statusAction: true,
  },
  {
    name: "setSheetsNoOperation",
    call: (c) => c.setSheetsNoOperation([1], true),
    fn: () => api.setSheetsNoOperation as unknown as Mock,
    statusAction: true,
  },
  {
    name: "retryPropagation",
    call: (c) => c.retryPropagation(),
    fn: () => api.retryPropagation as unknown as Mock,
    statusAction: false,
  },
  {
    name: "dismissPropagation",
    call: (c) => c.dismissPropagation("x"),
    fn: () => api.dismissPropagation as unknown as Mock,
    statusAction: false,
  },
  {
    name: "syncSheets",
    call: (c) => c.syncSheets(),
    fn: () => api.syncSheets as unknown as Mock,
    statusAction: false,
  },
  {
    name: "voidPaper",
    call: (c) => c.voidPaper("x"),
    fn: () => api.voidPaper as unknown as Mock,
    statusAction: false,
  },
];

describe("P-FE-8 409 reloads the paper and current", () => {
  it.each(ACTIONS)(
    "P-FE-8 $name: a 409 keeps the message, reloads the selected paper and current",
    async ({ call, fn }) => {
      const { result } = await mount();
      const server = paperResponse({ id: 7, status: "MORNING_SUBMITTED" });
      api.getById.mockResolvedValue(server);
      api.getCurrent.mockResolvedValue(
        currentResponse({ delivery: server, ordering: null }),
      );
      fn().mockRejectedValue(paperApiError(409, "Paper is already FINALIZED"));

      await run({ result }, call);

      expect(result.current.error).toBe("Paper is already FINALIZED");
      expect(api.getById).toHaveBeenCalledWith(7);
      expect(api.getCurrent).toHaveBeenCalledTimes(2);
      expect(result.current.selectedPaper?.status).toBe("MORNING_SUBMITTED");
      expect(result.current.selectedPaperWorkflow?.canFinalize).toBe(true);
      expect(result.current.current?.delivery?.paper.status).toBe(
        "MORNING_SUBMITTED",
      );
    },
  );

  it.each(ACTIONS.filter((a) => a.statusAction))(
    "P-FE-8 $name: a 400 does not reload anything",
    async ({ call, fn }) => {
      const { result } = await mount();
      fn().mockRejectedValue(
        paperApiError(
          400,
          "Cannot transition from NIGHT_SUBMITTED to FINALIZED",
        ),
      );
      await run({ result }, call);
      expect(result.current.error).toBe(
        "Cannot transition from NIGHT_SUBMITTED to FINALIZED",
      );
      expect(api.getById).not.toHaveBeenCalled();
      expect(api.getCurrent).toHaveBeenCalledTimes(1);
    },
  );
});

// ---------------------------------------------------------------------------
describe("P-FE-10 / P-FE-11 successful actions", () => {
  const STATUS_ACTIONS = ACTIONS.filter(
    (a) => a.statusAction && a.name !== "setSheetsNoOperation",
  );

  it.each(STATUS_ACTIONS)(
    "P-FE-11 $name: the answer replaces the selection and `current` is reloaded; no other GET (PA-11.7)",
    async ({ call, fn }) => {
      const { result } = await mount();
      const after = paperResponse({ id: 7, status: "MORNING_SUBMITTED" });
      const currentAfter = currentResponse({ delivery: after, ordering: null });
      fn().mockResolvedValue({ ...after, warnings: [] });
      api.getCurrent.mockResolvedValue(currentAfter);

      await run({ result }, call);

      expect(result.current.error).toBeNull();
      expect(api.getById).not.toHaveBeenCalled();
      expect(api.getAll).toHaveBeenCalledTimes(1); // only the first load
      expect(api.getCurrent).toHaveBeenCalledTimes(2);
      expect(result.current.current).toEqual(currentAfter);
      expect(result.current.selectedPaper?.status).toBe("MORNING_SUBMITTED");
      expect(result.current.selectedPaperWorkflow?.canRevertMorning).toBe(true);
    },
  );

  it("P-FE-11b the paper's row in the list is replaced by the answer; other rows are kept", async () => {
    const list = listResponse([
      paperDetail({ id: 7, status: "NIGHT_SUBMITTED" }),
      paperDetail({ id: 6, saleDate: "2097-03-09", status: "FINALIZED" }),
    ]);
    const { result } = await mount(undefined, list);
    const after = paperResponse({ id: 7, status: "MORNING_SUBMITTED" });
    api.submitMorning.mockResolvedValue(after);
    api.getCurrent.mockResolvedValue(currentResponse({ delivery: after }));

    await run({ result }, (c) => c.submitMorning());

    expect(result.current.papers.map((p) => [p.id, p.status])).toEqual([
      [7, "MORNING_SUBMITTED"],
      [6, "FINALIZED"],
    ]);
  });

  it.each([
    [
      "reopenPaper",
      (c: PaperContextValue) => c.reopenPaper("fix"),
      () => api.reopen as unknown as Mock,
      () => paperResponse({ id: 7, status: "REOPENED" }),
    ],
    [
      "revertMorning",
      (c: PaperContextValue) => c.revertMorning("fix"),
      () => api.revertMorning as unknown as Mock,
      () => paperResponse({ id: 7, status: "NIGHT_SUBMITTED" }),
    ],
    [
      "dismissPropagation",
      (c: PaperContextValue) => c.dismissPropagation("x"),
      () => api.dismissPropagation as unknown as Mock,
      () => ({ dismissed: 1, propagation: emptyPropagation }),
    ],
  ])(
    "P-FE-10 %s resolves true on success and false on failure",
    async (_name, call, fn, answer) => {
      const { result } = await mount();
      api.getCurrent.mockResolvedValue(
        currentResponse({ delivery: paperResponse({ id: 7 }) }),
      );

      fn().mockResolvedValueOnce(answer());
      let ok: unknown;
      await run({ result }, async (c) => {
        ok = await call(c);
      });
      expect(ok).toBe(true);

      fn().mockRejectedValueOnce(paperApiError(400, "Reason is required"));
      await run({ result }, async (c) => {
        ok = await call(c);
      });
      expect(ok).toBe(false);
    },
  );
});

// ---------------------------------------------------------------------------
describe("P-FE-13 no-operation toggle", () => {
  it("P-FE-13 the response replaces the selection directly (no extra GET), `current` is refreshed, and only isUpdatingSheets is set while saving", async () => {
    const { result } = await mount(
      currentResponse({
        delivery: paperResponse({
          id: 7,
          status: "DRAFT",
          sheets: [sheet(1), sheet(2)],
        }),
      }),
    );
    const updated = paperResponse({
      id: 7,
      status: "DRAFT",
      sheets: [sheet(1, "Route 1", true), sheet(2)],
    });
    let resolve!: (v: unknown) => void;
    api.setSheetsNoOperation.mockReturnValue(
      new Promise((r) => (resolve = r)) as never,
    );
    api.getCurrent.mockResolvedValue(currentResponse({ delivery: updated }));

    let pending!: Promise<void>;
    await act(async () => {
      pending = result.current.setSheetsNoOperation([1], true);
    });
    expect(result.current.isUpdatingSheets).toBe(true);
    expect(result.current.isLoading).toBe(false);
    expect(api.setSheetsNoOperation).toHaveBeenCalledWith(7, {
      sheetIds: [1],
      noOperation: true,
    });

    await act(async () => {
      resolve(updated);
      await pending;
    });
    expect(result.current.isUpdatingSheets).toBe(false);
    expect(result.current.selectedPaper?.order_sheet[0].no_operation).toBe(
      true,
    );
    expect(api.getById).not.toHaveBeenCalled();
    expect(api.getCurrent).toHaveBeenCalledTimes(2);
  });

  // ---------------------------------------------------------------------------
  describe("P-FE-14 expectedStatus (PA-11.8)", () => {
    it("P-FE-14 finalize and reopen send the status the screen shows", async () => {
      const { result } = await mount(
        currentResponse({
          delivery: paperResponse({ id: 7, status: "MORNING_SUBMITTED" }),
        }),
      );
      api.getCurrent.mockResolvedValue(
        currentResponse({
          delivery: paperResponse({ id: 7, status: "FINALIZED" }),
        }),
      );

      api.finalize.mockResolvedValue(finalizeResult({ id: 7 }));
      await run({ result }, (c) => c.finalizePaper());
      expect(api.finalize).toHaveBeenCalledWith(7, "MORNING_SUBMITTED");

      api.reopen.mockResolvedValue(reopenResult({ id: 7 }));
      await run({ result }, (c) => c.reopenPaper("fix"));
      expect(api.reopen).toHaveBeenCalledWith(7, "fix", "FINALIZED");
    });
  });

  // ---------------------------------------------------------------------------
  describe("P-FE-15 blockedBy (PA-5.10)", () => {
    const BLOCK =
      "Cannot finalize: the previous paper (2097-03-09) is DRAFT. Finalize it first.";

    it("P-FE-15 comes with the paper, is replaced by every answer and cleared when no paper is shown", async () => {
      const { result } = await mount(
        currentResponse({
          delivery: paperResponse({
            id: 7,
            status: "MORNING_SUBMITTED",
            blockedBy: BLOCK,
          }),
        }),
      );
      expect(result.current.selectedPaperBlockedBy).toBe(BLOCK);

      api.finalize.mockResolvedValue(
        finalizeResult({ id: 7, blockedBy: null }),
      );
      api.getCurrent.mockResolvedValue(
        currentResponse({
          delivery: paperResponse({ id: 7, status: "FINALIZED" }),
        }),
      );
      await run({ result }, (c) => c.finalizePaper());
      expect(result.current.selectedPaperBlockedBy).toBeNull();

      api.getByDate.mockResolvedValue(
        paperResponse({ id: 3, saleDate: "2097-03-01", blockedBy: BLOCK }),
      );
      await run({ result }, (c) => c.selectDate("2097-03-01"));
      expect(result.current.selectedPaperBlockedBy).toBe(BLOCK);

      api.getByDate.mockRejectedValue(
        paperApiError(404, "Order paper not found"),
      );
      await run({ result }, (c) => c.selectDate("2097-03-02"));
      expect(result.current.selectedPaperBlockedBy).toBeNull();
    });
  });

  // ---------------------------------------------------------------------------
  describe("P-FE-16 syncSheets (PA-4.11)", () => {
    const draft = () =>
      currentResponse({
        delivery: paperResponse({ id: 7, status: "DRAFT", sheets: [sheet(1)] }),
      });

    it("P-FE-16a applies the answer, resolves the number of routes added and does not refetch the paper", async () => {
      const { result } = await mount(draft());
      const after = paperResponse({
        id: 7,
        status: "DRAFT",
        sheets: [sheet(1), sheet(2)],
      });
      api.syncSheets.mockResolvedValue({ ...after, sheetsAdded: 1 });
      api.getCurrent.mockResolvedValue(currentResponse({ delivery: after }));

      let added: number | null | undefined;
      await run({ result }, async (c) => {
        added = await c.syncSheets();
      });

      expect(api.syncSheets).toHaveBeenCalledWith(7);
      expect(added).toBe(1);
      expect(result.current.selectedPaper?.order_sheet).toHaveLength(2);
      expect(result.current.isUpdatingSheets).toBe(false);
      expect(api.getById).not.toHaveBeenCalled();
    });

    it("P-FE-16b a failure resolves null and shows the message in the routes scope", async () => {
      const { result } = await mount(draft());
      api.syncSheets.mockRejectedValue(
        paperApiError(
          400,
          "Sheets can only be synced while the paper is DRAFT (paper is FINALIZED)",
        ),
      );

      let added: number | null | undefined;
      await run({ result }, async (c) => {
        added = await c.syncSheets();
      });

      expect(added).toBeNull();
      expect(result.current.error).toBe(
        "Sheets can only be synced while the paper is DRAFT (paper is FINALIZED)",
      );
      expect(result.current.errorScope).toBe("routes");
    });
  });

  // ---------------------------------------------------------------------------
  describe("P-FE-17 voidPaper (PA-21)", () => {
    it("P-FE-17a success: the date has no paper any more; the list and `current` are reloaded", async () => {
      const { result } = await mount(
        currentResponse({
          delivery: paperResponse({ id: 7, status: "DRAFT" }),
          ordering: null,
        }),
      );
      api.voidPaper.mockResolvedValue({
        voided: true,
        paperId: 7,
        saleDate: DATES.delivery,
      });
      api.getCurrent.mockResolvedValue(
        currentResponse({ delivery: null, ordering: null }),
      );

      let ok: boolean | undefined;
      await run({ result }, async (c) => {
        ok = await c.voidPaper("mistake");
      });

      expect(api.voidPaper).toHaveBeenCalledWith(7, "mistake");
      expect(ok).toBe(true);
      expect(result.current.selectedPaper).toBeNull();
      expect(result.current.selectedPaperId).toBeNull();
      expect(result.current.selectedSaleDate).toBe(DATES.delivery);
      expect(result.current.error).toBeNull();
      expect(api.getAll).toHaveBeenCalledTimes(2);
      expect(api.getCurrent).toHaveBeenCalledTimes(2);
    });

    it("P-FE-17b a 409 (the paper holds data): resolves false, keeps the message and reloads the paper", async () => {
      const { result } = await mount(
        currentResponse({
          delivery: paperResponse({ id: 7, status: "DRAFT" }),
          ordering: null,
        }),
      );
      const message =
        "This paper holds saved data and cannot be voided (order lines: 3, collection rows: 0, vehicle allocations: 0)";
      api.voidPaper.mockRejectedValue(paperApiError(409, message));
      api.getById.mockResolvedValue(paperResponse({ id: 7, status: "DRAFT" }));

      let ok: boolean | undefined;
      await run({ result }, async (c) => {
        ok = await c.voidPaper("mistake");
      });

      expect(ok).toBe(false);
      expect(result.current.error).toBe(message);
      expect(result.current.selectedPaperId).toBe(7);
      expect(api.getById).toHaveBeenCalledWith(7);
    });
  });

  // ---------------------------------------------------------------------------
  describe("P-FE-18 retry / dismiss take the summary from their answer (PA-10.4, PA-10.6)", () => {
    const failedPaper = () =>
      paperResponse({
        id: 7,
        status: "FINALIZED",
        propagation: {
          status: "FAILED",
          failed: 1,
          failures: [
            {
              id: 1,
              type: "CLIENT_TRAYS_FORWARD",
              attempts: 5,
              last_error: "x",
              updated_at: "2097-03-10T00:00:00Z",
            },
          ],
        },
      });

    it("P-FE-18 no extra GET /propagation after retry or dismiss", async () => {
      const { result } = await mount(
        currentResponse({ delivery: failedPaper() }),
      );

      api.retryPropagation.mockResolvedValue({
        requeued: 1,
        propagation: { ...emptyPropagation, status: "IN_PROGRESS", pending: 1 },
      });
      await run({ result }, (c) => c.retryPropagation());
      expect(result.current.selectedPaperPropagation).toMatchObject({
        status: "IN_PROGRESS",
        pending: 1,
      });

      api.dismissPropagation.mockResolvedValue({
        dismissed: 1,
        propagation: { ...emptyPropagation, status: "COMPLETE", dismissed: 1 },
      });
      await run({ result }, (c) => c.dismissPropagation("accepted"));
      expect(result.current.selectedPaperPropagation).toMatchObject({
        status: "COMPLETE",
        dismissed: 1,
      });

      expect(api.getPropagation).not.toHaveBeenCalled();
    });
  });
});
