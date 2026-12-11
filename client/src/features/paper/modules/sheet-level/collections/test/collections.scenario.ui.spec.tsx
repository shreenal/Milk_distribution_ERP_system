// @vitest-environment jsdom
/**
 * Collections UI scenarios.
 * Scenarios: S-150 .. S-155   (spec: CD-8.1 .. CD-8.6, CD-3.8, CD-6.1, CD-14.10)
 *
 * The page is rendered with its real hooks, real CollectionsGrid and a real QueryClient. Only the network
 * module (collectionsApi), the toast, the paper context, the auth store and AG Grid itself are replaced.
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/shared/components/ui/toast";

import { collectionsApi } from "../api/collections.api";
import CollectionsPage from "../pages/CollectionsPage";
import {
  T0,
  T1,
  T2,
  apiError,
  collectionsResponse,
  saveResponse,
} from "./collections-ui.harness";

const auth = vi.hoisted(() => ({ role: "EMPLOYEE" as "EMPLOYEE" | "ADMIN" }));

vi.mock("@/features/paper/context", () => ({
  usePaperContext: () => ({ selectedSheetId: 1 }),
}));
vi.mock("@/features/auth/store/authStore", () => ({
  useAuthStore: (select: (s: unknown) => unknown) =>
    select({ user: { id: 1, username: "u", role: auth.role } }),
}));
vi.mock("@/shared/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("../api/collections.api", () => ({
  collectionsApi: {
    getSheet: vi.fn(),
    saveMilkNight: vi.fn(),
    saveNonMilkNight: vi.fn(),
    saveMilkMorning: vi.fn(),
    saveNonMilkMorning: vi.fn(),
    saveMilkAdmin: vi.fn(),
    saveNonMilkAdmin: vi.fn(),
  },
}));
vi.mock("ag-grid-react", async () => ({
  AgGridReact: (await import("./collections-ui.harness")).AgGridStub,
}));

const api = vi.mocked(collectionsApi);
const toastAdd = vi.mocked(toast.add);

const STALE =
  "Collections data has changed since you last loaded it. Please refresh and re-apply your changes before saving again.";

/** Each fetch gets its own deep copy (the grid stub mutates rows); the last response repeats. */
function queueSheets(...responses: ReturnType<typeof collectionsResponse>[]) {
  let i = 0;
  api.getSheet.mockImplementation(async () =>
    structuredClone(responses[Math.min(i++, responses.length - 1)]),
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
      <CollectionsPage />
    </QueryClientProvider>,
  );
  return queryClient;
}

/** grid 0 = milk, grid 1 = non-milk */
const cell = async (grid: 0 | 1, clientId: number, field: string) =>
  within((await screen.findAllByTestId("grid"))[grid]).getByTestId(
    `cell-${clientId}-${field}`,
  ) as HTMLInputElement;
const typeInto = async (
  grid: 0 | 1,
  clientId: number,
  field: string,
  value: string,
) => fireEvent.change(await cell(grid, clientId, field), { target: { value } });
const click = async (name: string) =>
  fireEvent.click(await screen.findByRole("button", { name }));
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });

beforeEach(() => {
  vi.resetAllMocks();
  auth.role = "EMPLOYEE";
});
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
});

// ---------------------------------------------------------------------------
describe("S-150 no background refetch", () => {
  it("S-150 window focus and network reconnect with unsaved edits: sheet not refetched, edit and token unchanged", async () => {
    queueSheets(collectionsResponse({ token: T0, milk: [{ clientId: 10 }] }));
    api.saveMilkNight.mockResolvedValue(saveResponse(T1));
    const queryClient = renderPage();

    // Control: an ordinary query on the same client DOES refetch on focus / reconnect, so the events below are effective.
    const probe = vi.fn().mockResolvedValue(1);
    const unsubscribe = new QueryObserver(queryClient, {
      queryKey: ["probe"],
      queryFn: probe,
    }).subscribe(() => undefined);
    await waitFor(() => expect(probe).toHaveBeenCalledTimes(1));

    await typeInto(0, 10, "officeCashCollection", "5");
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await settle();

    await waitFor(() => expect(probe.mock.calls.length).toBeGreaterThan(1)); // control refetched
    unsubscribe();

    expect(api.getSheet).toHaveBeenCalledTimes(1); // the Collections sheet did not
    expect((await cell(0, 10, "officeCashCollection")).value).toBe("5");
    await click("Save Night");
    await waitFor(() => expect(api.saveMilkNight).toHaveBeenCalledTimes(1));
    expect(api.saveMilkNight).toHaveBeenLastCalledWith(1, {
      entries: [{ clientId: 10, officeCashCollection: 5 }],
      expectedUpdatedAt: T0,
    });
  });
});

// ---------------------------------------------------------------------------
describe("S-151 one token, two categories", () => {
  it("S-151 both categories edited: milk then non-milk, the second save uses the token returned by the first", async () => {
    queueSheets(
      collectionsResponse({
        token: T0,
        milk: [{ clientId: 10 }, { clientId: 11 }],
        nonMilk: [{ clientId: 10 }],
      }),
    );
    api.saveMilkNight.mockResolvedValueOnce(saveResponse(T1));
    api.saveNonMilkNight.mockResolvedValueOnce(saveResponse(T2));
    renderPage();

    await typeInto(0, 10, "officeCashCollection", "5");
    await typeInto(1, 10, "officeCashCollection", "7");
    await click("Save Night");

    await waitFor(() => expect(api.saveNonMilkNight).toHaveBeenCalledTimes(1));
    expect(api.saveMilkNight).toHaveBeenCalledWith(1, {
      entries: [{ clientId: 10, officeCashCollection: 5 }],
      expectedUpdatedAt: T0,
    });
    expect(api.saveNonMilkNight).toHaveBeenCalledWith(1, {
      entries: [{ clientId: 10, officeCashCollection: 7 }],
      expectedUpdatedAt: T1,
    });
    await waitFor(() =>
      expect(toastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ type: "success" }),
      ),
    );
  });

  it("S-151b a category with no edits is skipped", async () => {
    queueSheets(
      collectionsResponse({
        token: T0,
        milk: [{ clientId: 10 }],
        nonMilk: [{ clientId: 10 }],
      }),
    );
    api.saveNonMilkNight.mockResolvedValueOnce(saveResponse(T1));
    renderPage();

    await typeInto(1, 10, "officeCashCollection", "7");
    await click("Save Night");

    await waitFor(() => expect(api.saveNonMilkNight).toHaveBeenCalledTimes(1));
    expect(api.saveMilkNight).not.toHaveBeenCalled();
    expect(api.saveNonMilkNight).toHaveBeenCalledWith(1, {
      entries: [{ clientId: 10, officeCashCollection: 7 }],
      expectedUpdatedAt: T0,
    });
  });

  it("S-151c milk saved, non-milk fails: the first stays saved, an error is shown and the screen is reloaded", async () => {
    queueSheets(
      collectionsResponse({
        token: T0,
        milk: [{ clientId: 10 }],
        nonMilk: [{ clientId: 10 }],
      }),
    );
    api.saveMilkNight.mockResolvedValueOnce(saveResponse(T1));
    api.saveNonMilkNight.mockRejectedValueOnce(apiError(409, STALE));
    renderPage();

    await typeInto(0, 10, "officeCashCollection", "5");
    await typeInto(1, 10, "officeCashCollection", "7");
    await click("Save Night");

    await waitFor(() =>
      expect(toastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ type: "error" }),
      ),
    );
    await waitFor(() => expect(api.getSheet).toHaveBeenCalledTimes(2)); // reloaded
    expect(api.saveMilkNight).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
describe("S-152 full phase rows", () => {
  it("S-152 editing one morning cell sends cash AND cheque of that client only; untouched clients are not sent", async () => {
    queueSheets(
      collectionsResponse({
        token: T0,
        milk: [
          { clientId: 10, cashCollection: 200, chequeCollection: 50 },
          { clientId: 11, cashCollection: 0, chequeCollection: 0 },
        ],
      }),
    );
    api.saveMilkMorning.mockResolvedValueOnce(saveResponse(T1));
    renderPage();

    await typeInto(0, 10, "cashCollection", "300");
    await click("Save Morning");

    await waitFor(() => expect(api.saveMilkMorning).toHaveBeenCalledTimes(1));
    expect(api.saveMilkMorning).toHaveBeenCalledWith(1, {
      entries: [{ clientId: 10, cashCollection: 300, chequeCollection: 50 }],
      expectedUpdatedAt: T0,
    });
    expect(api.saveNonMilkMorning).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
describe("S-153 role-based controls", () => {
  it("S-153 EMPLOYEE: no Save Admin button, no admin columns", async () => {
    auth.role = "EMPLOYEE";
    queueSheets(collectionsResponse({ admin: false }));
    renderPage();
    await screen.findAllByTestId("grid");
    expect(screen.queryByRole("button", { name: "Save Admin" })).toBeNull();
    const headers = screen.getAllByTestId("grid-headers")[0].textContent ?? "";
    for (const hidden of [
      "Online",
      "Bank Deposit",
      "Total (Admin)",
      "Grand Total",
    ]) {
      expect(headers).not.toContain(hidden);
    }
  });

  it("S-153b ADMIN: Save Admin button and admin columns are present", async () => {
    auth.role = "ADMIN";
    queueSheets(
      collectionsResponse({
        admin: true,
        status: "MORNING_SUBMITTED",
        permissions: { canEditAdminCollections: true },
      }),
    );
    renderPage();
    await screen.findAllByTestId("grid");
    expect(screen.getByRole("button", { name: "Save Admin" })).toBeTruthy();
    expect(screen.getAllByTestId("grid-headers")[0].textContent).toContain(
      "Bank Deposit",
    );
  });
});

// ---------------------------------------------------------------------------
describe("S-154 failed save", () => {
  it.each([
    ["400 business rule", 400, "Client 99 does not belong to MILK category."],
    ["409 stale", 409, STALE],
  ])(
    "S-154 %s: toast with the server message, grid reloaded, edits cleared",
    async (_name, status, message) => {
      queueSheets(
        collectionsResponse({
          token: T0,
          milk: [{ clientId: 10, officeCashCollection: 0 }],
        }),
      );
      api.saveMilkNight.mockRejectedValueOnce(apiError(status, message));
      renderPage();

      await typeInto(0, 10, "officeCashCollection", "5");
      expect((await cell(0, 10, "officeCashCollection")).value).toBe("5");
      await click("Save Night");

      await waitFor(() =>
        expect(toastAdd).toHaveBeenCalledWith(
          expect.objectContaining({
            type: "error",
            title: "Save failed",
            description: message,
          }),
        ),
      );
      await waitFor(() => expect(api.getSheet).toHaveBeenCalledTimes(2));
      await waitFor(async () =>
        expect((await cell(0, 10, "officeCashCollection")).value).toBe("0"),
      ); // edit gone
    },
  );
});

// ---------------------------------------------------------------------------
describe("S-155 cross-phase edits (current behavior, open question Q16)", () => {
  it("S-155 morning cash typed, then Save Night pressed: night is saved and the typed morning cash is discarded", async () => {
    queueSheets(
      collectionsResponse({
        token: T0,
        milk: [
          { clientId: 10, cashCollection: 0 },
          { clientId: 11, officeCashCollection: 0 },
        ],
      }),
    );
    api.saveMilkNight.mockResolvedValueOnce(saveResponse(T1));
    renderPage();

    await typeInto(0, 10, "cashCollection", "300"); // morning edit
    await typeInto(0, 11, "officeCashCollection", "9"); // night edit
    await click("Save Night");

    await waitFor(() => expect(api.saveMilkNight).toHaveBeenCalledTimes(1));
    expect(api.saveMilkNight.mock.calls[0][1].entries).toContainEqual({
      clientId: 11,
      officeCashCollection: 9,
    });
    expect(api.saveMilkMorning).not.toHaveBeenCalled();

    await waitFor(() => expect(api.getSheet).toHaveBeenCalledTimes(2));
    await waitFor(async () =>
      expect((await cell(0, 10, "cashCollection")).value).toBe("0"),
    ); // morning edit discarded
  });
});
