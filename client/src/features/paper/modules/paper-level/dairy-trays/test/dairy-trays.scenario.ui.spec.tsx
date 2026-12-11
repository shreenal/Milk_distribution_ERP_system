// @vitest-environment jsdom
/**
 * Dairy Trays - frontend behavior (DairyTraysPage with its real hooks, grid column logic, toolbar and admin panel).
 * Scenarios: DY-130 to DY-143 and DY-156 to DY-160 (behavioral spec C11, F4, F5; DT-14.5, DT-3.3, DT-5.11, DT-11.1).
 *
 * Replaced: the HTTP client (`@/shared/api/http`, so the real dairyTraysApi runs and its URLs are asserted), the toast,
 * the paper context, the auth store and `ag-grid-react` (a stub that runs the real column definitions, valueParser and
 * editable callbacks). Real: useDairyTrays, useSaveDairyTrays, useRecalculateDairyTrays, DairyTraysPage, DairyTraysGrid
 * logic, toolbar, admin panel, keepsEditsOn409, `@/shared/api/error`, and `@/features/paper/utils/error`
 * (not provided: its behavior is assumed, see the coverage map).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
  onlineManager,
  useQuery,
} from "@tanstack/react-query";

import {
  DISCREPANCY_TEXT,
  RETRY_TEXT,
  STALE_TEXT,
  T0,
  T1,
  TIMEOUT_TEXT,
  apiError,
  dairyResponse,
  deferred,
  gridHandlers,
  saveResult,
  type RowSpec,
} from "./dairy-trays-ui.harness";

const h = vi.hoisted(() => ({
  http: { get: vi.fn(), post: vi.fn() },
  toast: { add: vi.fn() },
  auth: { role: "EMPLOYEE" },
  paper: { id: 1 as number | null },
}));

vi.mock("@/shared/api/http", () => ({ http: h.http }));
vi.mock("@/shared/components/ui/toast", () => ({ toast: h.toast }));
vi.mock("@/features/paper/context", () => ({
  usePaperContext: () => ({ selectedPaperId: h.paper.id }),
}));
vi.mock("@/features/auth/store/authStore", () => ({
  useAuthStore: (sel: (s: unknown) => unknown) =>
    sel({ user: { role: h.auth.role } }),
}));
vi.mock("ag-grid-react", async () => {
  const harness = await import("./dairy-trays-ui.harness");
  return { AgGridReact: harness.DairyAgGridStub };
});

import DairyTraysPage from "../pages/DairyTraysPage";

const KEY = ["dairy-trays", "paper", 1];
const V1: RowSpec = { vehicleId: 1, taken: 10 };

let qc: QueryClient;
let rerenderUi: (ui: React.ReactElement) => void;

const tree = (extra?: React.ReactNode) => (
  <QueryClientProvider client={qc}>
    <DairyTraysPage />
    {extra}
  </QueryClientProvider>
);

async function mount(
  resp: ReturnType<typeof dairyResponse>,
  extra?: React.ReactNode,
) {
  h.http.get.mockResolvedValue({ data: resp });
  qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const r = render(tree(extra));
  rerenderUi = r.rerender;
  await screen.findByRole("heading", { name: "Dairy Trays" });
}

const field = "tray_1_returned";
const input = (vehicleId = 1, session = "NIGHT", f = field) =>
  screen.getByTestId(`cell-${vehicleId}-${session}-${f}`) as HTMLInputElement;
const maybeInput = (vehicleId = 1, session = "NIGHT", f = field) =>
  screen.queryByTestId(`cell-${vehicleId}-${session}-${f}`);
const shown = (vehicleId = 1, session = "NIGHT", f = field) =>
  screen.getByTestId(`view-${vehicleId}-${session}-${f}`).textContent;
const type = (el: HTMLElement, value: string) =>
  fireEvent.change(el, { target: { value } });
const saveBtn = () =>
  screen.getByRole("button", {
    name: /save (tray returns|reconciliation)|saving/i,
  }) as HTMLButtonElement;
const btn = (name: string | RegExp) =>
  screen.getByRole("button", { name }) as HTMLButtonElement;
const toasts = () =>
  h.toast.add.mock.calls.map(
    (c) => c[0] as { title: string; description?: string; type: string },
  );
const settle = () => new Promise((r) => setTimeout(r, 60));
const getCalls = () => h.http.get.mock.calls.length;

beforeEach(() => {
  h.http.get.mockReset();
  h.http.post.mockReset();
  h.toast.add.mockClear();
  h.auth.role = "EMPLOYEE";
  h.paper.id = 1;
});
afterEach(() => {
  cleanup();
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
});

describe("page states and layout", () => {
  it("DY-130 a: no paper selected shows a message and loads nothing", async () => {
    h.paper.id = null;
    qc = new QueryClient();
    render(tree());
    expect(await screen.findByText("No paper selected.")).toBeTruthy();
    expect(h.http.get).not.toHaveBeenCalled();
  });

  it("DY-130 b: loading state, then the grid", async () => {
    const d = deferred<{ data: unknown }>();
    h.http.get.mockReturnValue(d.promise);
    qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(tree());
    expect(await screen.findByText(/Loading dairy trays/)).toBeTruthy();
    d.resolve({ data: dairyResponse({ rows: [V1] }) });
    await screen.findByRole("heading", { name: "Dairy Trays" });
  });

  it("DY-130 c: a load error shows the backend message", async () => {
    h.http.get.mockRejectedValue(
      apiError(404, { message: "Order paper not found" }),
    );
    qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(tree());
    expect(await screen.findByText(/Order paper not found/)).toBeTruthy();
  });

  it("DY-131: one section per session, each with its own pinned totals row, an extra Session column; an empty session shows a message", async () => {
    await mount(dairyResponse({ rows: [V1, { vehicleId: 2, taken: 4 }] }));
    expect(screen.getByText("NIGHT session")).toBeTruthy();
    expect(screen.getByText("MORNING session")).toBeTruthy();
    expect(screen.getByTestId("total-NIGHT").textContent).toContain(
      "Total (2 vehicles)",
    );
    expect(screen.getByTestId("headers-NIGHT").textContent).toContain(
      "Vehicle",
    );
    expect(screen.getByTestId("headers-NIGHT").textContent).toContain(
      "Session",
    );
    expect(
      screen.getByText("No dairy tray activity for this session."),
    ).toBeTruthy();
    expect(screen.queryByTestId("grid-MORNING")).toBeNull();
  });
});

describe("DY-132 which cells are editable", () => {
  const rows: RowSpec[] = [
    { vehicleId: 1, taken: 10 },
    { vehicleId: 2, taken: 6, inactive: true },
    { vehicleId: 3, taken: 5, trayTypeId: 2 },
  ];

  it("DY-132 a: only Returned of an active vehicle and an active tray type is editable; never the totals row", async () => {
    await mount(dairyResponse({ rows, withInactiveTray: true }));
    expect(maybeInput(1, "NIGHT", "tray_1_returned")).not.toBeNull();
    expect(maybeInput(2, "NIGHT", "tray_1_returned")).toBeNull(); // inactive vehicle
    expect(maybeInput(3, "NIGHT", "tray_2_returned")).toBeNull(); // inactive tray type
    expect(screen.queryByTestId("cell-1-NIGHT-tray_1_opening")).toBeNull();
    expect(screen.queryByTestId("cell-1-NIGHT-tray_1")).toBeNull();
    expect(screen.queryByTestId("cell-0-NIGHT-tray_1_returned")).toBeNull();
  });

  it("DY-132 b: a paper that is not editable has no editable cell and the save button is disabled", async () => {
    await mount(dairyResponse({ status: "FINALIZED", rows }));
    expect(maybeInput(1)).toBeNull();
    expect(saveBtn().disabled).toBe(true);
    expect(screen.getByText(/current status: FINALIZED/)).toBeTruthy();
  });

  it("DY-132 c: in reconcile mode (admin) only the inactive vehicle or tray type is editable", async () => {
    h.auth.role = "ADMIN";
    await mount(dairyResponse({ rows, withInactiveTray: true }));
    fireEvent.click(btn("Reconcile inactive entries"));
    await waitFor(() => expect(btn("Back to normal entry")).toBeTruthy());
    expect(maybeInput(1, "NIGHT", "tray_1_returned")).toBeNull();
    expect(maybeInput(2, "NIGHT", "tray_1_returned")).not.toBeNull();
    expect(maybeInput(3, "NIGHT", "tray_2_returned")).not.toBeNull();
  });
});

describe("typing and the draft", () => {
  it("DY-133: a blank becomes 0; a whole number 0 to 2000 is accepted; anything else keeps the old value with an error toast", async () => {
    await mount(dairyResponse({ rows: [V1] }));
    for (const bad of ["12.5", "-1", "abc", "2001"]) {
      h.toast.add.mockClear();
      type(input(), bad);
      expect(
        toasts().some(
          (t) => t.title === "Invalid returned value" && t.type === "error",
        ),
        bad,
      ).toBe(true);
      expect(input().value, bad).toBe("0");
    }
    type(input(), "4");
    expect(input().value).toBe("4");
    type(input(), "");
    expect(input().value).toBe("0");
    h.http.post.mockResolvedValue({ data: saveResult() });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(h.http.post).toHaveBeenCalledTimes(1));
    expect(h.http.post.mock.calls[0][1].entries[0].returned).toBe(0);
  });

  it("DY-134 a: the draft captures the token at the first edit and sends only edited cells; a background token change does not alter the save", async () => {
    await mount(dairyResponse({ rows: [V1, { vehicleId: 2, taken: 4 }] }));
    type(input(1), "6");
    await act(async () => {
      qc.setQueryData(
        KEY,
        dairyResponse({ token: T1, rows: [V1, { vehicleId: 2, taken: 4 }] }),
      );
    });
    h.http.post.mockResolvedValue({ data: saveResult() });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(h.http.post).toHaveBeenCalledTimes(1));
    const [url, payload] = h.http.post.mock.calls[0];
    expect(url).toBe("/api/dairy-trays/1/save");
    expect(payload).toEqual({
      expectedUpdatedAt: T0,
      entries: [
        { vehicleId: 1, trayTypeId: 1, returned: 6, deliverySession: "NIGHT" },
      ],
    });
  });

  it("DY-134 b: Save with no edited cell shows an info toast and sends nothing", async () => {
    await mount(dairyResponse({ rows: [V1] }));
    fireEvent.click(saveBtn());
    expect(
      toasts().some(
        (t) => t.title === "No changes to save" && t.type === "info",
      ),
    ).toBe(true);
    expect(h.http.post).not.toHaveBeenCalled();
  });

  it("DY-135: more than 5000 edited cells is an error toast and nothing is sent", async () => {
    await mount(dairyResponse({ rows: [V1] }));
    const row = { vehicleId: 1, deliverySession: "NIGHT" };
    await act(async () => {
      for (let t = 1; t <= 5001; t++)
        gridHandlers.NIGHT({
          data: row,
          colDef: { field: `tray_${t}_returned` },
          newValue: 1,
        });
    });
    fireEvent.click(saveBtn());
    expect(
      toasts().some(
        (t) => t.title === "Too many dairy tray changes" && t.type === "error",
      ),
    ).toBe(true);
    expect(h.http.post).not.toHaveBeenCalled();
  }, 60_000);
});

describe("save outcomes", () => {
  it("DY-136 and DY-159: a successful save sets the cache token, shows a success toast, keeps the saved values and disables editing and Save until the refetch ends", async () => {
    await mount(dairyResponse({ rows: [V1] }));
    type(input(), "5");
    const refetch = deferred<{ data: unknown }>();
    h.http.post.mockResolvedValue({ data: saveResult() });
    // the hook and the page both invalidate (the second cancels the first), so every refetch is held open
    h.http.get.mockReturnValue(refetch.promise);
    fireEvent.click(saveBtn());

    await waitFor(() =>
      expect(
        toasts().some(
          (t) => t.title === "Dairy tray returns saved" && t.type === "success",
        ),
      ).toBe(true),
    );
    expect(
      (qc.getQueryData(KEY) as { dairyTraysUpdatedAt: string })
        .dairyTraysUpdatedAt,
    ).toBe(T1);
    // refetch still pending: saved value stays, no input, Save disabled
    expect(shown()).toBe("5");
    expect(maybeInput()).toBeNull();
    expect(saveBtn().disabled).toBe(true);

    refetch.resolve({
      data: dairyResponse({
        token: T1,
        rows: [{ vehicleId: 1, taken: 10, returned: 5 }],
      }),
    });
    await waitFor(() => expect(maybeInput()).not.toBeNull());
    expect(input().value).toBe("5");
    expect(saveBtn().disabled).toBe(false);
  });

  it('DY-160: a save that returns changed false shows the info toast "No changes saved"', async () => {
    await mount(dairyResponse({ rows: [V1] }));
    type(input(), "3");
    h.http.post.mockResolvedValue({
      data: saveResult({ changed: false, token: T0 }),
    });
    fireEvent.click(saveBtn());
    await waitFor(() =>
      expect(
        toasts().some(
          (t) => t.title === "No changes saved" && t.type === "info",
        ),
      ).toBe(true),
    );
  });

  it("DY-137: 400: edits kept, a toast carries the message and the details, no reload", async () => {
    await mount(dairyResponse({ rows: [V1] }));
    type(input(), "11");
    h.http.post.mockRejectedValue(
      apiError(400, {
        message: "One or more returns were rejected",
        details: [
          'Vehicle "Veh 1" (NIGHT): 11 BrandX Blue tray returned exceeds the outstanding balance of 10',
        ],
      }),
    );
    fireEvent.click(saveBtn());
    await waitFor(() =>
      expect(
        toasts().some(
          (t) => t.title === "Dairy tray save failed" && t.type === "error",
        ),
      ).toBe(true),
    );
    const t = toasts().find((x) => x.title === "Dairy tray save failed")!;
    expect(t.description).toContain("One or more returns were rejected");
    expect(t.description).toContain("outstanding balance of 10"); // assumes extractErrorMessage prints details[] (I-7)
    expect(input().value).toBe("11");
    await settle();
    expect(getCalls()).toBe(1);
  });

  it.each([
    ["DY-138 / DY-158 stale token", STALE_TEXT],
    ["DY-138 exhausted retries", RETRY_TEXT],
  ])(
    "%s: 409 meaning the data changed: draft discarded, grid reloaded, error toast",
    async (_n, message) => {
      await mount(dairyResponse({ rows: [V1] }));
      type(input(), "6");
      h.http.post.mockRejectedValue(apiError(409, { message }));
      // another user saved a return of 2 in the meantime: the reload brings that value, the typed 6 is gone
      h.http.get.mockResolvedValue({
        data: dairyResponse({
          token: T1,
          rows: [{ vehicleId: 1, taken: 10, returned: 2 }],
        }),
      });
      fireEvent.click(saveBtn());
      await waitFor(() => expect(getCalls()).toBeGreaterThanOrEqual(2));
      await waitFor(() => expect(input().value).toBe("2"));
      expect(
        toasts().some(
          (t) => t.title === "Dairy tray save failed" && t.type === "error",
        ),
      ).toBe(true);
    },
  );

  it('DY-156: 409 "took too long, nothing was saved": edits kept, no reload', async () => {
    await mount(dairyResponse({ rows: [V1] }));
    type(input(), "6");
    h.http.post.mockRejectedValue(apiError(409, { message: TIMEOUT_TEXT }));
    fireEvent.click(saveBtn());
    await waitFor(() =>
      expect(toasts().some((t) => t.title === "Dairy tray save failed")).toBe(
        true,
      ),
    );
    expect(
      toasts().find((t) => t.title === "Dairy tray save failed")!.description,
    ).toContain("took too long");
    expect(input().value).toBe("6");
    await settle();
    expect(getCalls()).toBe(1);
  });

  it("DY-157: 409 return discrepancy: edits kept, no reload, the message and details are shown", async () => {
    await mount(dairyResponse({ rows: [V1] }));
    type(input(), "6");
    h.http.post.mockRejectedValue(
      apiError(409, {
        message: DISCREPANCY_TEXT,
        details: [
          '2026-10-30, vehicle "Veh 1" (NIGHT): 10 BrandX Blue tray returned but only 6 outstanding',
        ],
      }),
    );
    fireEvent.click(saveBtn());
    await waitFor(() =>
      expect(toasts().some((t) => t.title === "Dairy tray save failed")).toBe(
        true,
      ),
    );
    const d = toasts().find(
      (t) => t.title === "Dairy tray save failed",
    )!.description!;
    expect(d).toContain("outstanding balance");
    expect(d).toContain("only 6 outstanding"); // assumes extractErrorMessage prints details[] (I-7)
    expect(input().value).toBe("6");
    await settle();
    expect(getCalls()).toBe(1);
  });

  it("DY-139: focus and reconnect with unsaved edits do not refetch the dairy query (a control query on the same client does)", async () => {
    const control = vi.fn().mockResolvedValue(1);
    function Control() {
      useQuery({ queryKey: ["control"], queryFn: control, staleTime: 0 });
      return null;
    }
    await mount(dairyResponse({ rows: [V1] }), <Control />);
    type(input(), "6");
    await waitFor(() => expect(control).toHaveBeenCalledTimes(1));
    const before = getCalls();
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await waitFor(() => expect(control.mock.calls.length).toBeGreaterThan(1)); // the events do fire
    await settle();
    expect(getCalls()).toBe(before);
    expect(input().value).toBe("6");
  });
});

describe("admin panel", () => {
  it("DY-140 a: the panel is shown only to an ADMIN", async () => {
    await mount(dairyResponse({ rows: [V1] }));
    expect(screen.queryByText("Admin tools")).toBeNull();
    cleanup();
    h.auth.role = "ADMIN";
    await mount(dairyResponse({ rows: [V1] }));
    expect(screen.getByText("Admin tools")).toBeTruthy();
  });

  it("DY-140 b: the reconcile toggle resets the draft, refetches, switches the toolbar and the save route; it is disabled when the paper is not editable", async () => {
    h.auth.role = "ADMIN";
    await mount(
      dairyResponse({ rows: [V1, { vehicleId: 2, taken: 6, inactive: true }] }),
    );
    type(input(1), "4");
    const before = getCalls();
    fireEvent.click(btn("Reconcile inactive entries"));
    await waitFor(() => expect(getCalls()).toBeGreaterThan(before));
    expect(btn("Save Reconciliation")).toBeTruthy();
    expect(maybeInput(1)).toBeNull();

    type(input(2), "3");
    h.http.post.mockResolvedValue({ data: saveResult() });
    fireEvent.click(btn("Save Reconciliation"));
    await waitFor(() => expect(h.http.post).toHaveBeenCalledTimes(1));
    expect(h.http.post.mock.calls[0][0]).toBe(
      "/api/dairy-trays/1/reconcile-inactive",
    );
    await waitFor(() =>
      expect(
        toasts().some((t) => t.title === "Dairy tray reconciliation saved"),
      ).toBe(true),
    );

    cleanup();
    await mount(dairyResponse({ status: "FINALIZED", rows: [V1] }));
    expect(btn("Reconcile inactive entries").disabled).toBe(true);
  });

  it("DY-140 c: the range form needs both dates", async () => {
    h.auth.role = "ADMIN";
    await mount(dairyResponse({ rows: [V1] }));
    expect(btn("Recalculate dairy trays").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Sale date from"), {
      target: { value: "2026-10-01" },
    });
    expect(btn("Recalculate dairy trays").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Sale date to"), {
      target: { value: "2026-10-05" },
    });
    expect(btn("Recalculate dairy trays").disabled).toBe(false);
  });

  it("DY-141: a successful range recalculation shows a toast with the paper count and lists the paper and operation ids", async () => {
    h.auth.role = "ADMIN";
    await mount(dairyResponse({ rows: [V1] }));
    fireEvent.change(screen.getByLabelText("Sale date from"), {
      target: { value: "2026-10-01" },
    });
    fireEvent.change(screen.getByLabelText("Sale date to"), {
      target: { value: "2026-10-02" },
    });
    h.http.post.mockResolvedValue({
      data: {
        papersQueued: 2,
        fromDate: "2026-10-01",
        toDate: "2026-10-02",
        operations: [
          { paperId: 5, operationId: 9 },
          { paperId: 6, operationId: 10 },
        ],
      },
    });
    fireEvent.click(btn("Recalculate dairy trays"));
    await waitFor(() => expect(h.http.post).toHaveBeenCalledTimes(1));
    expect(h.http.post.mock.calls[0]).toEqual([
      "/api/dairy-trays/recalculate",
      { fromDate: "2026-10-01", toDate: "2026-10-02" },
    ]);
    await waitFor(() =>
      expect(
        toasts().some(
          (t) =>
            t.title === "Dairy tray recalculation queued" &&
            t.type === "success",
        ),
      ).toBe(true),
    );
    expect(
      toasts().find((t) => t.title === "Dairy tray recalculation queued")!
        .description,
    ).toContain("2 paper(s)");
    expect(
      screen.getByText(/paper #5 \(operation #9\), paper #6 \(operation #10\)/),
    ).toBeTruthy();
  });
});

describe("no header, paper change", () => {
  it("DY-142: rows without a header (token null) are not editable, a message explains why, Save is disabled", async () => {
    await mount(dairyResponse({ token: null, rows: [V1] }));
    expect(maybeInput()).toBeNull();
    expect(
      screen.getByText(/has not been generated for this paper/),
    ).toBeTruthy();
    expect(saveBtn().disabled).toBe(true);
  });

  it("DY-143: changing the selected paper remounts the page and drops unsaved edits", async () => {
    await mount(dairyResponse({ rows: [V1] }));
    type(input(), "6");
    expect(input().value).toBe("6");
    h.paper.id = 2;
    h.http.get.mockResolvedValue({ data: dairyResponse({ rows: [V1] }) });
    await act(async () => {
      rerenderUi(tree());
    });
    await waitFor(() =>
      expect(
        h.http.get.mock.calls.some((c) => c[0] === "/api/dairy-trays/2"),
      ).toBe(true),
    );
    await waitFor(() => expect(input().value).toBe("0"));
  });
});
