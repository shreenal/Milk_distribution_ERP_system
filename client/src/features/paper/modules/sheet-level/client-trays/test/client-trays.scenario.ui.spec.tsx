// @vitest-environment jsdom
/**
 * Client Trays – frontend behavior (ClientTraysPage with its real hooks, real ClientsGrid column logic,
 * real QueryClient). Replaced: clientTraysApi, the toast, the paper context, the auth store, ag-grid-react.
 * Scenarios: T-96 (UI part), T-120 .. T-130, T-148 .. T-152
 * (spec: CT-3.3, CT-4.6, CT-4.8, CT-5.11, CT-8.4, CT-9.4, CT-9.7, CT-11.1)
 *
 * Place in the frontend at  src/features/paper/modules/sheet-level/client-trays/test/  (next to the Orders UI tests).
 * Needs jsdom and @testing-library/react (same as the Orders UI spec). The `@` alias must work in vitest.
 */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/shared/components/ui/toast";

import { clientTraysApi } from "../api/client-trays.api";
import ClientTraysPage from "../pages/ClientTraysPage";
import { apiError, T0, T1, traySheet } from "./client-trays-ui.harness";

const h = vi.hoisted(() => ({ sheetId: 1 as number | null, role: "EMPLOYEE" }));

vi.mock("@/features/paper/context", () => ({
  usePaperContext: () => ({ selectedSheetId: h.sheetId }),
}));
vi.mock("@/features/auth/store/authStore", () => ({
  useAuthStore: (select: (s: unknown) => unknown) =>
    select({ user: { role: h.role } }),
}));
vi.mock("@/shared/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("../api/client-trays.api", () => ({
  clientTraysApi: {
    getSheet: vi.fn(),
    saveTrayEntries: vi.fn(),
    recalculateRange: vi.fn(),
  },
}));
vi.mock("ag-grid-react", async () => {
  const harness = await import("./client-trays-ui.harness");
  return { AgGridReact: harness.TrayAgGridStub };
});

const STALE =
  "Client Trays data has changed since you last loaded it. Please refresh and re-apply your changes before saving again.";
const RACE =
  "Another save changed this sheet at the same time. Please reload and retry.";
const RETRIES =
  "Your request conflicted with another update and could not be completed. Please retry.";
const TIMEOUT =
  "The request took too long and nothing was saved. Please retry.";

// The fake backend: what the next GET returns, and what a successful save does to it.
const server = {
  token: T0 as string | null,
  returned: {} as Record<string, number>,
  milk: [10, 11],
  nonMilk: [10],
  editable: true,
  status: "NIGHT_SUBMITTED",
  types: [{ id: 1 }, { id: 2, active: false }] as {
    id: number;
    active?: boolean;
  }[],
};

const getSheet = vi.mocked(clientTraysApi.getSheet);
const save = vi.mocked(clientTraysApi.saveTrayEntries);
const recalc = vi.mocked(clientTraysApi.recalculateRange);
const toastAdd = vi.mocked(toast.add);

beforeEach(() => {
  h.sheetId = 1;
  h.role = "EMPLOYEE";
  Object.assign(server, {
    token: T0,
    returned: {},
    milk: [10, 11],
    nonMilk: [10],
    editable: true,
    status: "NIGHT_SUBMITTED",
    types: [{ id: 1 }, { id: 2, active: false }],
  });
  for (const fn of [getSheet, save, recalc, toastAdd]) fn.mockReset();
  getSheet.mockImplementation(async () =>
    traySheet({
      status: server.status,
      editable: server.editable,
      token: server.token,
      types: server.types,
      milkClients: server.milk,
      nonMilkClients: server.nonMilk,
      returned: (category, clientId, trayTypeId) =>
        server.returned[`${category}:${clientId}:${trayTypeId}`] ?? 0,
    }),
  );
  save.mockImplementation(async (_sheetId, entries) => {
    server.token = T1;
    for (const e of entries)
      server.returned[`${e.category}:${e.clientId}:${e.trayTypeId}`] =
        e.returned;
    return {
      success: true,
      message: "Tray returns saved successfully",
      clientTraysUpdatedAt: T1,
    };
  });
});

afterEach(() => {
  cleanup();
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
});

function Control({ fn }: { fn: () => Promise<string> }) {
  useQuery({ queryKey: ["control"], queryFn: fn });
  return null;
}

async function renderPage(control?: () => Promise<string>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  // a fresh element each time, so a re-render is not skipped by React's identical-element bailout
  const ui = () => (
    <QueryClientProvider client={client}>
      <ClientTraysPage />
      {control ? <Control fn={control} /> : null}
    </QueryClientProvider>
  );
  const view = render(ui());
  await screen.findAllByTestId("grid");
  return { ...view, remount: () => view.rerender(ui()) };
}

const grid = (i: 0 | 1) => screen.getAllByTestId("grid")[i];
const cell = (g: 0 | 1, client: number, field: string) =>
  within(grid(g)).getByTestId(`cell-${client}-${field}`) as HTMLInputElement;
const edit = (g: 0 | 1, client: number, trayTypeId: number, value: string) =>
  fireEvent.change(cell(g, client, `tray_${trayTypeId}_returned`), {
    target: { value },
  });
const saveButton = () =>
  screen.getByRole("button", {
    name: /Save (Tray Returns|Reconciliation)/,
  }) as HTMLButtonElement;
const clickSave = () => fireEvent.click(saveButton());
const errorToast = () =>
  toastAdd.mock.calls
    .map((c) => c[0])
    .find((t) => (t as { type?: string }).type === "error") as
    { title: string; description: string } | undefined;

describe("Client Trays UI", () => {
  it("T-120 only the Returned cells of active tray types are editable; the totals row never; a non-editable status disables Save", async () => {
    await renderPage();
    expect(cell(0, 10, "tray_1_returned").tagName).toBe("INPUT");
    expect(cell(0, 10, "tray_1").tagName).toBe("SPAN"); // Trays
    expect(cell(0, 10, "tray_1_opening").tagName).toBe("SPAN");
    expect(cell(0, 10, "tray_1_closing").tagName).toBe("SPAN");
    expect(cell(0, 10, "tray_2_returned").tagName).toBe("SPAN"); // inactive tray type
    expect(
      within(within(grid(0)).getByTestId("row-total")).getByTestId(
        "cell-0-tray_1_returned",
      ).tagName,
    ).toBe("SPAN");
    expect(saveButton().disabled).toBe(false);
    cleanup();

    server.editable = false;
    server.status = "FINALIZED";
    const { container } = await renderPage();
    expect(container.querySelectorAll("input")).toHaveLength(0);
    expect(
      screen.getByText(
        /Returns can be edited only while the paper is Night Submitted or Reopened \(current status: FINALIZED\)/,
      ),
    ).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
  });

  it("T-121 Save sends every active Returned cell of both grids (edited or not) with the sheet's token", async () => {
    await renderPage();
    edit(0, 11, 1, "3");
    clickSave();
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const [sheetId, entries, expected, reconcile] = save.mock.calls[0];
    expect(sheetId).toBe(1);
    expect(expected).toBe(T0);
    expect(reconcile).toBeFalsy();
    expect(entries).toHaveLength(3);
    expect(entries).toEqual(
      expect.arrayContaining([
        { clientId: 10, trayTypeId: 1, category: "MILK", returned: 0 },
        { clientId: 11, trayTypeId: 1, category: "MILK", returned: 3 },
        { clientId: 10, trayTypeId: 1, category: "NON_MILK", returned: 0 },
      ]),
    );
    expect(entries.some((e) => e.trayTypeId === 2)).toBe(false); // inactive tray type is never sent in normal mode
  });

  it("T-122 a successful save takes the token from the response, reloads and shows a success toast; the next save uses the new token", async () => {
    await renderPage();
    edit(0, 10, 1, "3");
    clickSave();
    await waitFor(() => expect(getSheet).toHaveBeenCalledTimes(2));
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Client trays saved", type: "success" }),
    );
    await waitFor(() => expect(cell(0, 10, "tray_1_returned").value).toBe("3"));
    clickSave();
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[1][2]).toBe(T1);
  });

  it.each([
    ["stale token (T-123 / T-148)", STALE],
    ["unique-key race (T-148)", RACE],
    ["exhausted serialization retries (T-148)", RETRIES],
  ])(
    "T-123 / T-148 409 meaning the sheet changed – %s: edits cleared, sheet reloaded, error toast",
    async (_name, message) => {
      save.mockRejectedValueOnce(apiError(409, { message }));
      await renderPage();
      edit(0, 10, 1, "3");
      clickSave();
      await waitFor(() => expect(errorToast()).toBeDefined());
      await waitFor(() => expect(getSheet).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(cell(0, 10, "tray_1_returned").value).toBe("0"),
      );
    },
  );

  it("T-124 400 over-return: edits kept, no reload, the toast carries the message and the details", async () => {
    const detail =
      'Client "Client 10": 9 Brand Colour1 Tray tray returned exceeds the outstanding balance of 5';
    save.mockRejectedValueOnce(
      apiError(400, {
        message: "One or more returns were rejected",
        details: [detail],
      }),
    );
    await renderPage();
    edit(0, 10, 1, "9");
    clickSave();
    await waitFor(() => expect(errorToast()).toBeDefined());
    expect(errorToast()!.description).toContain(
      "exceeds the outstanding balance of 5",
    );
    expect(getSheet).toHaveBeenCalledTimes(1);
    expect(cell(0, 10, "tray_1_returned").value).toBe("9");
  });

  it("T-149 the timeout 409 keeps the edits and does not reload", async () => {
    save.mockRejectedValueOnce(apiError(409, { message: TIMEOUT }));
    await renderPage();
    edit(0, 10, 1, "3");
    clickSave();
    await waitFor(() => expect(errorToast()).toBeDefined());
    expect(getSheet).toHaveBeenCalledTimes(1);
    expect(cell(0, 10, "tray_1_returned").value).toBe("3");
    clickSave(); // the retry carries the kept edit
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[1][1]).toContainEqual({
      clientId: 10,
      trayTypeId: 1,
      category: "MILK",
      returned: 3,
    });
  });

  it("T-150 a return-discrepancy 409 (details list) keeps the edits, does not reload, and shows the details", async () => {
    const detail =
      '2026-10-29, client "Client 11": 5 Brand Colour1 Tray tray returned but only 3 outstanding';
    save.mockRejectedValueOnce(
      apiError(409, {
        message:
          "This change would leave returned trays higher than the outstanding balance. Correct the returns first, then repeat the change",
        details: [detail],
      }),
    );
    await renderPage();
    edit(0, 10, 1, "3");
    clickSave();
    await waitFor(() => expect(errorToast()).toBeDefined());
    expect(errorToast()!.description).toContain(
      "returned but only 3 outstanding",
    );
    expect(getSheet).toHaveBeenCalledTimes(1);
    expect(cell(0, 10, "tray_1_returned").value).toBe("3");
  });

  it("T-125 nothing to save (no Returned cell on the sheet): toast 'Nothing to save', nothing is sent", async () => {
    server.milk = [];
    server.nonMilk = [];
    await renderPage();
    clickSave();
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Nothing to save", type: "error" }),
    );
    expect(save).not.toHaveBeenCalled();
  });

  describe("T-126 ADMIN reconciliation mode", () => {
    it("T-126a toggling drops edits and reloads; only inactive Returned cells are editable and sent, to the reconcile route", async () => {
      h.role = "ADMIN";
      await renderPage();
      edit(0, 10, 1, "3");
      fireEvent.click(
        screen.getByRole("button", { name: "Reconcile inactive trays" }),
      );
      await waitFor(() => expect(getSheet).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(cell(0, 10, "tray_2_returned").tagName).toBe("INPUT"),
      );
      expect(cell(0, 10, "tray_1_returned").tagName).toBe("SPAN");
      expect(cell(0, 10, "tray_1_returned").textContent).toBe("0"); // the edit was dropped
      expect(saveButton().textContent).toContain("Save Reconciliation");

      edit(0, 10, 2, "2");
      clickSave();
      await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
      const [, entries, expected, reconcile] = save.mock.calls[0];
      expect(reconcile).toBe(true);
      expect(expected).toBe(T0);
      expect(entries).toHaveLength(3);
      expect(entries.every((e) => e.trayTypeId === 2)).toBe(true);
      expect(entries).toContainEqual({
        clientId: 10,
        trayTypeId: 2,
        category: "MILK",
        returned: 2,
      });
    });

    it("T-126b the toggle is hidden for a non-admin; with no inactive tray types the reconcile save reports 'Nothing to save'", async () => {
      await renderPage();
      expect(screen.queryByText("Reconcile inactive trays")).toBeNull();
      cleanup();
      getSheet.mockClear(); // count only the second render's calls (mockClear keeps the implementation)

      h.role = "ADMIN";
      server.types = [{ id: 1 }];
      await renderPage();
      fireEvent.click(
        screen.getByRole("button", { name: "Reconcile inactive trays" }),
      );
      await waitFor(() => expect(getSheet).toHaveBeenCalledTimes(2));
      clickSave();
      expect(toastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Nothing to save" }),
      );
      expect(save).not.toHaveBeenCalled();
    });
  });

  it.each(["7.5", "-3", "abc", "2001"])(
    "T-127 / T-151 value %s in a Returned cell: toast naming the client, no request sent",
    async (value) => {
      await renderPage();
      edit(0, 10, 1, value);
      clickSave();
      expect(toastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Invalid returned quantity",
          type: "error",
        }),
      );
      expect(errorToast()!.description).toContain("Client 10");
      expect(save).not.toHaveBeenCalled();
    },
  );

  it("T-127 / T-152 a blank Returned cell is sent as 0", async () => {
    await renderPage();
    edit(0, 10, 1, "4");
    edit(0, 10, 1, "");
    clickSave();
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0][1]).toContainEqual({
      clientId: 10,
      trayTypeId: 1,
      category: "MILK",
      returned: 0,
    });
  });

  it("T-128 focus and reconnect with unsaved edits: the sheet is not refetched, the token is unchanged (a control query on the same client IS refetched)", async () => {
    const control = vi.fn(async () => "x");
    await renderPage(control);
    await waitFor(() => expect(control).toHaveBeenCalledTimes(1));
    edit(0, 10, 1, "3");

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await waitFor(() => expect(control.mock.calls.length).toBeGreaterThan(1)); // proves the events fire
    expect(getSheet).toHaveBeenCalledTimes(1);
    expect(cell(0, 10, "tray_1_returned").value).toBe("3");
    clickSave();
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0][2]).toBe(T0);
  });

  it("T-129 [partly] switching to another sheet remounts the page: edits and reconcile mode are gone", async () => {
    // Not covered: a SECOND observer of the same query key mounting during edits (accepted residual risk, CT-9.7).
    h.role = "ADMIN";
    const { remount } = await renderPage();
    edit(0, 10, 1, "3");
    fireEvent.click(
      screen.getByRole("button", { name: "Reconcile inactive trays" }),
    );
    await waitFor(() =>
      expect(saveButton().textContent).toContain("Save Reconciliation"),
    );
    h.sheetId = 2;
    remount();
    await waitFor(() => expect(getSheet).toHaveBeenCalledWith(2));
    await waitFor(() =>
      expect(saveButton().textContent).toContain("Save Tray Returns"),
    );
    expect(cell(0, 10, "tray_1_returned").value).toBe("0");
  });

  it("T-130 / T-96 an admin range recalculation shows the queued operations, and does not reload the open sheet or touch its edits", async () => {
    h.role = "ADMIN";
    recalc.mockResolvedValue({
      papersQueued: 2,
      fromDate: "2026-10-01",
      toDate: "2026-10-05",
      operations: [
        { paperId: 11, operationId: 101 },
        { paperId: 12, operationId: 102 },
      ],
    });
    await renderPage();
    edit(0, 10, 1, "3");
    fireEvent.change(screen.getByLabelText("Sale date from"), {
      target: { value: "2026-10-01" },
    });
    fireEvent.change(screen.getByLabelText("Sale date to"), {
      target: { value: "2026-10-05" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Recalculate client trays" }),
    );

    await waitFor(() =>
      expect(recalc).toHaveBeenCalledWith("2026-10-01", "2026-10-05"),
    );
    await waitFor(() =>
      expect(toastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Recalculation queued",
          type: "success",
          description: expect.stringContaining(
            "2 paper(s) from 2026-10-01 to 2026-10-05",
          ),
        }),
      ),
    );
    expect(
      await screen.findByText(
        /paper #11 \(operation #101\), paper #12 \(operation #102\)/,
      ),
    ).toBeTruthy();
    expect(getSheet).toHaveBeenCalledTimes(1);
    expect(cell(0, 10, "tray_1_returned").value).toBe("3");
  });
});
