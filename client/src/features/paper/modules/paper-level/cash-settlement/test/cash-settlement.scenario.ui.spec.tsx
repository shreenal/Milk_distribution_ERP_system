// @vitest-environment jsdom
/**
 * Cash Settlement UI scenarios.
 * Scenarios: S-150 .. S-155, S-156 .. S-158, S-162 .. S-164   (spec: CS-18.1 .. CS-18.9, CS-10.7, CS-4.4)
 *
 * The page is rendered with its real hooks (useCashSettlement, useSaveCashSettlement), real sections and a real
 * QueryClient. Replaced: cashSettlementApi, the toast, the paper context and the three masters hooks (not provided).
 * `@/shared/api/error` and `@/features/paper/utils/error` are real.
 * Place in src/features/paper/modules/paper-level/cash-settlement/test/ (imports ../api and ../pages; adjust if the folder differs).
 */
import {
  QueryClient,
  QueryClientProvider,
  QueryObserver,
  focusManager,
  onlineManager,
} from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/shared/components/ui/toast";

import { cashSettlementApi } from "../api/cash-settlement.api";
import CashSettlementPage from "../pages/CashSettlementPage";
import {
  T0,
  T1,
  T2,
  apiError,
  cashView,
  saveResponse,
} from "./cash-settlement-ui.harness";

vi.mock("@/features/paper/context", () => ({
  usePaperContext: () => ({ selectedPaperId: 7 }),
}));
vi.mock("@/shared/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/features/masters/banks/queries/useBanks", () => ({
  useActiveBanks: () => ({
    data: [{ id: 1, name: "Bank A" }],
    isLoading: false,
    error: null,
  }),
}));
vi.mock("@/features/masters/employees/queries/useEmployees", () => ({
  useActiveEmployees: () => ({
    data: [{ id: 1, name: "Emp A" }],
    isLoading: false,
    error: null,
  }),
}));
vi.mock("@/features/masters/expense-type/queries/useExpenseTypes", () => ({
  useActiveExpenseTypes: () => ({
    data: [{ id: 1, name: "Fuel" }],
    isLoading: false,
    error: null,
  }),
}));
vi.mock("../api/cash-settlement.api", () => ({
  cashSettlementApi: {
    getPaper: vi.fn(),
    saveRouteExpenses: vi.fn(),
    saveRouteDenominations: vi.fn(),
    saveDirectCollections: vi.fn(),
    saveBankDeposits: vi.fn(),
  },
}));

const api = vi.mocked(cashSettlementApi);
const toastAdd = vi.mocked(toast.add);

const STALE =
  "Cash Settlement data has changed since you last loaded it. Please refresh and re-apply your changes before saving again.";
const EXHAUSTED =
  "Your request conflicted with another update and could not be completed. Please retry.";
const TIMEOUT =
  "The request took too long and nothing was saved. Please retry.";

type View = ReturnType<typeof cashView>;

/** Each fetch gets its own copy; the last response repeats for any further refetch. */
function queueViews(...views: View[]) {
  let i = 0;
  api.getPaper.mockImplementation(
    async () =>
      structuredClone(views[Math.min(i++, views.length - 1)]) as never,
  );
}

function renderPage() {
  const queryClient = new QueryClient({
    // Defaults deliberately aggressive: the page's own hook options must be what stops a refetch.
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
      },
    },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <CashSettlementPage />
    </QueryClientProvider>,
  );
  return queryClient;
}

const loaded = () => screen.findByRole("heading", { name: "Cash Settlement" });
const field = (id: string) => document.getElementById(id) as HTMLInputElement;
const denom = (sheetId: number, f = "note500") =>
  field(`route-${sheetId}-${f}`);
const expenseAmount = (id: number) => field(`expense-expense-${id}`);
const typeInto = (el: HTMLInputElement, value: string) =>
  fireEvent.change(el, { target: { value } });
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });
const toasts = () =>
  toastAdd.mock.calls.map(
    (c) => c[0] as { title: string; description?: string; type: string },
  );

beforeEach(() => {
  vi.resetAllMocks();
});
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
});

describe("S-150 token handling", () => {
  it("S-150 each save sends the token of the last load / last save and the screen is updated without a GET", async () => {
    const view = cashView({ token: T0 });
    queueViews(view);
    api.saveRouteDenominations
      .mockResolvedValueOnce(saveResponse(view, T1) as never)
      .mockResolvedValueOnce(saveResponse(view, T2) as never);
    renderPage();
    await loaded();

    typeInto(denom(1), "3");
    click("Save route cash");
    await waitFor(() =>
      expect(api.saveRouteDenominations).toHaveBeenCalledTimes(1),
    );
    expect(api.saveRouteDenominations.mock.calls[0][0]).toBe(7);
    expect(api.saveRouteDenominations.mock.calls[0][1].expectedUpdatedAt).toBe(
      T0,
    );
    await waitFor(() =>
      expect(toasts().some((t) => t.title === "Cash settlement saved")).toBe(
        true,
      ),
    );
    expect(api.getPaper).toHaveBeenCalledTimes(1); // no follow-up GET

    typeInto(denom(1), "4");
    click("Save route cash");
    await waitFor(() =>
      expect(api.saveRouteDenominations).toHaveBeenCalledTimes(2),
    );
    expect(api.saveRouteDenominations.mock.calls[1][1].expectedUpdatedAt).toBe(
      T1,
    );
  });

  it("S-150b a save that changed nothing shows the info toast", async () => {
    const view = cashView();
    queueViews(view);
    api.saveRouteDenominations.mockResolvedValueOnce(
      saveResponse(view, T0, false) as never,
    );
    renderPage();
    await loaded();
    click("Save route cash");
    await waitFor(() =>
      expect(
        toasts().some(
          (t) => t.title === "No changes to save" && t.type === "info",
        ),
      ).toBe(true),
    );
  });
});

describe("S-151 submission status", () => {
  it("S-151 every problem is listed while editing, with the count; a ready paper says so", async () => {
    queueViews(
      cashView({
        routeMismatches: [
          "Route Route A cash mismatch. Expected 700, received 500",
        ],
        depositProblems: [
          "Bank deposits exceed available office cash. Available: 500, Deposited: 700",
        ],
      }),
    );
    renderPage();
    await loaded();
    expect(screen.getByText("2 problem(s)")).toBeTruthy();
    expect(screen.getByText(/Route Route A cash mismatch/)).toBeTruthy();
    expect(
      screen.getByText(/Bank deposits exceed available office cash/),
    ).toBeTruthy();
    cleanup();

    queueViews(cashView({ ready: true }));
    renderPage();
    await loaded();
    expect(screen.getByText("Ready")).toBeTruthy();
    expect(
      screen.getByText("Cash settlement is ready for submission."),
    ).toBeTruthy();
  });
});

describe("S-152 / S-153 payload shape", () => {
  it("S-152 an existing line sends its id, a new line none, a removed line goes to deletedExpenseIds", async () => {
    const view = cashView({
      expenses: [
        { id: 5, sheetId: 1, amount: 10 },
        { id: 6, sheetId: 1, amount: 20 },
      ],
    });
    queueViews(view);
    api.saveRouteExpenses.mockResolvedValueOnce(
      saveResponse(view, T1) as never,
    );
    renderPage();
    await loaded();

    typeInto(expenseAmount(5), "15");
    fireEvent.click(
      screen.getAllByRole("button", { name: "Delete expense from Route A" })[1],
    ); // line 6
    fireEvent.click(screen.getAllByRole("button", { name: "Add expense" })[1]); // new line on Route B
    // a new line starts at 0, which the page refuses to send (CS-5.4): give it a valid amount
    const added$ = Array.from(
      document.querySelectorAll<HTMLInputElement>(
        'input[id^="expense-expense-"]',
      ),
    ).find(
      (el) => el.id !== "expense-expense-5" && el.id !== "expense-expense-6",
    )!;
    typeInto(added$, "7");
    click("Save expenses");

    await waitFor(() => expect(api.saveRouteExpenses).toHaveBeenCalledTimes(1));
    const payload = api.saveRouteExpenses.mock.calls[0][1];
    expect(payload.deletedExpenseIds).toEqual([6]);
    const edited = payload.expenses.find((e) => e.id === 5);
    expect(edited).toEqual({ id: 5, sheetId: 1, expenseTypeId: 1, amount: 15 });
    const added = payload.expenses.find((e) => e.id === undefined);
    expect(added).toMatchObject({ sheetId: 2, expenseTypeId: 1, amount: 7 });
    expect(added).not.toHaveProperty("id");
    expect(payload.expenses.some((e) => e.id === 6)).toBe(false);
  });

  it("S-152b a new expense line left at 0 is refused on the screen (CS-5.4: zero is rejected) and nothing is sent", async () => {
    queueViews(cashView());
    renderPage();
    await loaded();
    fireEvent.click(screen.getAllByRole("button", { name: "Add expense" })[0]);
    click("Save expenses");
    await waitFor(() =>
      expect(
        toasts().some(
          (t) => t.title === "Invalid expense" && t.type === "error",
        ),
      ).toBe(true),
    );
    expect(api.saveRouteExpenses).not.toHaveBeenCalled();
  });

  it("S-153 every route entry carries all eight denomination fields", async () => {
    const view = cashView();
    queueViews(view);
    api.saveRouteDenominations.mockResolvedValueOnce(
      saveResponse(view, T1) as never,
    );
    renderPage();
    await loaded();
    typeInto(denom(1), "2");
    click("Save route cash");
    await waitFor(() =>
      expect(api.saveRouteDenominations).toHaveBeenCalledTimes(1),
    );
    const { denominations } = api.saveRouteDenominations.mock.calls[0][1];
    expect(denominations).toHaveLength(2);
    for (const d of denominations) {
      expect(Object.keys(d).sort()).toEqual(
        [
          "coins",
          "note10",
          "note100",
          "note20",
          "note200",
          "note2000",
          "note50",
          "note500",
          "sheetId",
        ].sort(),
      );
    }
    expect(denominations.find((d) => d.sheetId === 1)!.note500).toBe(2);
  });
});

describe("S-154 / S-158 / S-162 / S-163 failed saves", () => {
  it("S-163 400 with details: the toast carries the message and the details, the edits stay, no reload", async () => {
    queueViews(cashView());
    api.saveRouteDenominations.mockRejectedValueOnce(
      apiError(400, {
        message: "Invalid cash settlement entries",
        details: ["Sheet(s) 99 do not belong to paper 7"],
      }),
    );
    renderPage();
    await loaded();
    typeInto(denom(1), "5");
    click("Save route cash");
    await waitFor(() =>
      expect(
        toasts().some((t) => t.title === "Cash settlement save failed"),
      ).toBe(true),
    );
    const description = toasts().find(
      (t) => t.title === "Cash settlement save failed",
    )!.description!;
    expect(description).toContain("Invalid cash settlement entries");
    expect(description).toContain("• Sheet(s) 99 do not belong to paper 7");
    await settle();
    expect(denom(1).value).toBe("5");
    expect(api.getPaper).toHaveBeenCalledTimes(1);
  });

  it("S-158 the timeout 409 keeps the edits, does not reload, and a retry sends the same payload and token", async () => {
    const view = cashView({ token: T0 });
    queueViews(view);
    api.saveRouteDenominations
      .mockRejectedValueOnce(apiError(409, { message: TIMEOUT }))
      .mockResolvedValueOnce(saveResponse(view, T1) as never);
    renderPage();
    await loaded();
    typeInto(denom(1), "5");
    click("Save route cash");
    await waitFor(() =>
      expect(
        toasts().some((t) => t.title === "Cash settlement save failed"),
      ).toBe(true),
    );
    await settle();
    expect(denom(1).value).toBe("5");
    expect(api.getPaper).toHaveBeenCalledTimes(1);
    click("Save route cash");
    await waitFor(() =>
      expect(api.saveRouteDenominations).toHaveBeenCalledTimes(2),
    );
    expect(api.saveRouteDenominations.mock.calls[1]).toEqual(
      api.saveRouteDenominations.mock.calls[0],
    );
    expect(api.saveRouteDenominations.mock.calls[1][1].expectedUpdatedAt).toBe(
      T0,
    );
  });

  it.each([
    ["stale token", STALE],
    ["exhausted retries", EXHAUSTED],
  ])(
    "S-154 / S-162 %s (409): edits cleared, screen reloaded, the next save carries the new token",
    async (_name, message) => {
      queueViews(cashView({ token: T0 }), cashView({ token: T1 }));
      api.saveRouteDenominations
        .mockRejectedValueOnce(apiError(409, { message }))
        .mockResolvedValueOnce(
          saveResponse(cashView({ token: T1 }), T2) as never,
        );
      renderPage();
      await loaded();
      typeInto(denom(1), "5");
      click("Save route cash");

      await waitFor(() => expect(api.getPaper).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(toasts().some((t) => t.type === "error")).toBe(true),
      );
      await waitFor(() => expect(denom(1).value).toBe("0")); // edit gone

      typeInto(denom(1), "7");
      click("Save route cash");
      await waitFor(() =>
        expect(api.saveRouteDenominations).toHaveBeenCalledTimes(2),
      );
      expect(
        api.saveRouteDenominations.mock.calls[1][1].expectedUpdatedAt,
      ).toBe(T1);
    },
  );
});

describe("S-155 permissions", () => {
  it("S-155 sections are enabled only by workflow.permissions", async () => {
    queueViews(
      cashView({
        status: "REOPENED",
        permissions: {
          canEditDirectCollections: false,
          canEditBankDeposits: false,
        },
      }),
    );
    renderPage();
    await loaded();
    expect(
      (
        screen.getByRole("button", {
          name: "Save expenses",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    expect(
      (
        screen.getByRole("button", {
          name: "Save route cash",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    expect(
      (
        screen.getByRole("button", {
          name: "Save direct collections",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "Save bank deposits",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(denom(1).disabled).toBe(false);
  });

  it("S-155b a status that allows nothing disables every save and every input", async () => {
    queueViews(
      cashView({
        status: "FINALIZED",
        permissions: {
          canEditRouteExpenses: false,
          canEditRouteDenominations: false,
          canEditDirectCollections: false,
          canEditBankDeposits: false,
        },
      }),
    );
    renderPage();
    await loaded();
    for (const name of [
      "Save expenses",
      "Save route cash",
      "Save direct collections",
      "Save bank deposits",
    ]) {
      expect(
        (screen.getByRole("button", { name }) as HTMLButtonElement).disabled,
        name,
      ).toBe(true);
    }
    expect(denom(1).disabled).toBe(true);
  });
});

describe("S-156 / S-157 / S-164 drafts and refetch", () => {
  it("S-156 saving one section resets only that section; edits and removals in the other sections stay", async () => {
    const view = cashView({
      token: T0,
      expenses: [{ id: 5, sheetId: 1, amount: 10 }],
    });
    queueViews(view);
    api.saveRouteDenominations.mockResolvedValueOnce(
      saveResponse(view, T1) as never,
    );
    renderPage();
    await loaded();
    typeInto(expenseAmount(5), "99");
    typeInto(denom(1), "3");
    click("Save route cash");
    await waitFor(() =>
      expect(api.saveRouteDenominations).toHaveBeenCalledTimes(1),
    );
    await waitFor(() =>
      expect(toasts().some((t) => t.title === "Cash settlement saved")).toBe(
        true,
      ),
    );
    await settle();
    expect(denom(1).value).toBe("0"); // saved section reset from the response
    expect(expenseAmount(5).value).toBe("99"); // other section untouched
  });

  it("S-157 window focus and network reconnect with unsaved edits: not refetched, edit and token unchanged", async () => {
    const view = cashView({ token: T0 });
    queueViews(view);
    api.saveRouteDenominations.mockResolvedValueOnce(
      saveResponse(view, T1) as never,
    );
    const queryClient = renderPage();
    await loaded();

    // Control: an ordinary query on the same client DOES refetch on focus / reconnect, so the events below are effective.
    const probe = vi.fn().mockResolvedValue(1);
    const unsubscribe = new QueryObserver(queryClient, {
      queryKey: ["probe"],
      queryFn: probe,
    }).subscribe(() => undefined);
    await waitFor(() => expect(probe).toHaveBeenCalledTimes(1));

    typeInto(denom(1), "5");
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await settle();
    await waitFor(() => expect(probe.mock.calls.length).toBeGreaterThan(1)); // control refetched
    unsubscribe();

    expect(api.getPaper).toHaveBeenCalledTimes(1);
    expect(denom(1).value).toBe("5");
    click("Save route cash");
    await waitFor(() =>
      expect(api.saveRouteDenominations).toHaveBeenCalledTimes(1),
    );
    expect(api.saveRouteDenominations.mock.calls[0][1].expectedUpdatedAt).toBe(
      T0,
    );
  });

  it("S-164 a refetch that carries the token of the last own save does not reset drafts; data with another token resets all", async () => {
    const own = cashView({
      token: T1,
      expenses: [{ id: 5, sheetId: 1, amount: 10 }],
    });
    queueViews(
      cashView({ token: T0, expenses: [{ id: 5, sheetId: 1, amount: 10 }] }),
      own,
      cashView({ token: T2, expenses: [{ id: 5, sheetId: 1, amount: 10 }] }),
    );
    api.saveRouteDenominations.mockResolvedValueOnce(
      saveResponse(own, T1) as never,
    );
    renderPage();
    await loaded();

    typeInto(denom(1), "3");
    click("Save route cash");
    await waitFor(() =>
      expect(toasts().some((t) => t.title === "Cash settlement saved")).toBe(
        true,
      ),
    );

    typeInto(expenseAmount(5), "99");
    click("Refresh"); // returns the view with the token of our own save (T1)
    await waitFor(() => expect(api.getPaper).toHaveBeenCalledTimes(2));
    await screen.findByRole("button", { name: "Refresh" });
    expect(expenseAmount(5).value).toBe("99"); // drafts survive

    click("Refresh"); // returns data carrying another token (T2): someone else changed it
    await waitFor(() => expect(api.getPaper).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(expenseAmount(5).value).toBe("10")); // everything reset
  });
});
