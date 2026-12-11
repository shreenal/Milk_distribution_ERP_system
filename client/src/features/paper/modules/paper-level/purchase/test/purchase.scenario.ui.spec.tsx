// @vitest-environment jsdom
/**
 * Purchase – frontend behavior (PurchasePage with its real hooks, grid column logic, notices and admin panel).
 * Scenarios: PU-190 .. PU-203   (spec: PD-4, PD-5, PD-8, PD-10, PD-12, PD-23, PD-27, PD-38, PD-41, PD-56, PD-63, PD-66, PD-77, PD-78)
 *
 * Replaced: purchaseApi, the toast, the paper context, the auth store and `ag-grid-react` (a stub that runs the real
 * column definitions, valueParser and cellRenderer). Real: usePurchase, useSavePurchase, useSignOffZeroAllocation,
 * useRecalculatePurchaseRates, PurchasePage, PurchaseGrid, notices, admin panel, classifyPurchaseConflict,
 * `@/shared/api/error` and `@/features/paper/utils/error` (not provided: their behavior is assumed, see coverage map).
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
  RETRY_TEXT,
  STALE_TEXT,
  T0,
  T1,
  TIMEOUT_TEXT,
  apiError,
  purchaseResponse,
  type CellSpec,
} from "./purchase-ui.harness";

const h = vi.hoisted(() => ({
  api: {
    getPaper: vi.fn(),
    save: vi.fn(),
    signOffZeroAllocation: vi.fn(),
    recalculateRates: vi.fn(),
  },
  toast: { add: vi.fn() },
  auth: { role: "EMPLOYEE" },
}));

vi.mock("../api/purchase.api", () => ({ purchaseApi: h.api }));
vi.mock("@/shared/components/ui/toast", () => ({ toast: h.toast }));
vi.mock("@/features/paper/context", () => ({
  usePaperContext: () => ({ selectedPaperId: 1 }),
}));
vi.mock("@/features/auth/store/authStore", () => ({
  useAuthStore: (sel: (s: unknown) => unknown) =>
    sel({ user: { role: h.auth.role } }),
}));
vi.mock("ag-grid-react", async () => {
  const harness = await import("./purchase-ui.harness");
  return { AgGridReact: harness.PurchaseAgGridStub };
});

import PurchasePage from "../pages/PurchasePage";

const KEY = ["purchase", "paper", 1];
const unsaved: CellSpec = { vehicleId: 1, qty: 10, allocId: 11, allocQty: 10 };
const saved: CellSpec = {
  vehicleId: 2,
  qty: 4,
  allocId: 12,
  allocQty: 8,
  entryId: 5,
};

let qc: QueryClient;

async function mount(
  resp: ReturnType<typeof purchaseResponse>,
  extra?: React.ReactNode,
) {
  h.api.getPaper.mockResolvedValue(resp);
  qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={qc}>
      <PurchasePage />
      {extra}
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "Purchases" });
}

const input = (vehicleId = 1, field = "product_1") =>
  screen.getByTestId(`cell-${vehicleId}-NIGHT-${field}`) as HTMLInputElement;
const type = (el: HTMLElement, value: string) =>
  fireEvent.change(el, { target: { value } });
const saveBtn = () =>
  screen.getByRole("button", { name: /save purchase/i }) as HTMLButtonElement;
const btn = (name: string | RegExp) =>
  screen.getByRole("button", { name }) as HTMLButtonElement;
const hasUnsaved = () => screen.queryByText("Unsaved changes") !== null;
const toasts = () =>
  h.toast.add.mock.calls.map(
    (c) => c[0] as { title: string; description?: string; type: string },
  );
const settle = () => new Promise((r) => setTimeout(r, 60));

beforeEach(() => {
  h.api.getPaper.mockReset();
  h.api.save.mockReset();
  h.api.signOffZeroAllocation.mockReset();
  h.api.recalculateRates.mockReset();
  h.toast.add.mockClear();
  h.auth.role = "EMPLOYEE";
});
afterEach(() => {
  cleanup();
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
});

describe("Purchase page", () => {
  it("PU-190 the draft captures the token when editing starts; a background token change does not alter the save", async () => {
    await mount(purchaseResponse({ cells: [unsaved] }));
    type(input(), "6");
    expect(hasUnsaved()).toBe(true);
    await act(async () => {
      qc.setQueryData(KEY, purchaseResponse({ token: T1, cells: [unsaved] }));
    });
    h.api.save.mockResolvedValue({
      success: true,
      changed: true,
      purchasePaperUpdatedAt: T1,
      deletedEntryIds: [],
      ignoredEntries: [],
      shortfallWarnings: [],
    });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(h.api.save).toHaveBeenCalledTimes(1));
    expect(h.api.save.mock.calls[0][1].expectedUpdatedAt).toBe(T0);
  });

  it("PU-191 save sends every cell that has an allocation (edited or not) with the shown quantity and the allocation echo; cells without meta are skipped", async () => {
    await mount(
      purchaseResponse({
        cells: [unsaved, saved, { vehicleId: 3, qty: 0, noMeta: true }],
      }),
    );
    h.api.save.mockResolvedValue({
      success: true,
      changed: false,
      purchasePaperUpdatedAt: T0,
      deletedEntryIds: [],
      ignoredEntries: [],
      shortfallWarnings: [],
    });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(h.api.save).toHaveBeenCalledTimes(1));
    const [paperId, payload] = h.api.save.mock.calls[0];
    expect(paperId).toBe(1);
    expect(payload).toEqual({
      expectedUpdatedAt: T0,
      entries: [
        {
          vehicleId: 1,
          deliverySession: "NIGHT",
          distributorId: 1,
          category: "MILK",
          productId: 1,
          purchasedQty: 10,
          sourceAllocationId: 11,
          sourceAllocatedQty: 10,
        },
        {
          vehicleId: 2,
          deliverySession: "NIGHT",
          distributorId: 1,
          category: "MILK",
          productId: 1,
          purchasedQty: 4,
          sourceAllocationId: 12,
          sourceAllocatedQty: 8,
        },
      ],
    });
  });

  it("PU-191b a saved entry marked for removal goes to deletedEntryIds and not to entries", async () => {
    await mount(purchaseResponse({ cells: [unsaved, saved] }));
    fireEvent.click(screen.getByTitle("Remove this saved entry"));
    h.api.save.mockResolvedValue({
      success: true,
      changed: true,
      purchasePaperUpdatedAt: T1,
      deletedEntryIds: [5],
      ignoredEntries: [],
      shortfallWarnings: [],
    });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(h.api.save).toHaveBeenCalledTimes(1));
    const payload = h.api.save.mock.calls[0][1];
    expect(payload.deletedEntryIds).toEqual([5]);
    expect(
      payload.entries.map((e: { vehicleId: number }) => e.vehicleId),
    ).toEqual([1]);
  });

  it("PU-192 typing: 0..allocated with at most 2 decimals is accepted; blank is 0; anything else keeps the old value with an error toast", async () => {
    await mount(purchaseResponse({ cells: [unsaved] }));
    for (const bad of ["7.555", "-1", "abc", "11"]) {
      h.toast.add.mockClear();
      type(input(), bad);
      expect(
        toasts().some(
          (t) => t.title === "Invalid quantity" && t.type === "error",
        ),
        bad,
      ).toBe(true);
      expect(input().value, bad).toBe("10");
      expect(hasUnsaved(), bad).toBe(false);
    }
    type(input(), "6.25");
    expect(input().value).toBe("6.25");
    expect(hasUnsaved()).toBe(true);
    type(input(), "");
    h.api.save.mockResolvedValue({
      success: true,
      changed: true,
      purchasePaperUpdatedAt: T1,
      deletedEntryIds: [],
      ignoredEntries: [],
      shortfallWarnings: [],
    });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(h.api.save).toHaveBeenCalledTimes(1));
    expect(h.api.save.mock.calls[0][1].entries[0].purchasedQty).toBe(0);
  });

  it("PU-193 save success: draft cleared, query refetched, toast for changed, for ignored entries by reason, and for critical shortfalls", async () => {
    await mount(purchaseResponse({ cells: [unsaved] }));
    type(input(), "6");
    h.api.save.mockResolvedValue({
      success: true,
      changed: true,
      purchasePaperUpdatedAt: T1,
      deletedEntryIds: [],
      ignoredEntries: [
        { reason: "NOT_ALLOCATED_AND_NOT_SAVED" },
        { reason: "UNCHANGED_EXCEEDS_ALLOCATION" },
      ],
      shortfallWarnings: [{ entry: "x" }],
    });
    h.api.getPaper.mockResolvedValue(
      purchaseResponse({
        token: T1,
        cells: [{ ...unsaved, qty: 6, entryId: 9 }],
      }),
    );
    fireEvent.click(saveBtn());
    await waitFor(() =>
      expect(
        toasts().some(
          (t) => t.title === "Purchase saved" && t.type === "success",
        ),
      ).toBe(true),
    );
    await waitFor(() =>
      expect(h.api.getPaper.mock.calls.length).toBeGreaterThanOrEqual(2),
    );
    expect(hasUnsaved()).toBe(false);
    const ignored = toasts().find(
      (t) => t.title === "2 entries were not stored",
    )!;
    expect(ignored.type).toBe("warning");
    expect(ignored.description).toContain("never allocated or saved");
    expect(ignored.description).toContain("above a lowered allocation");
    expect(
      toasts().some(
        (t) => t.title === "Critical shortfall" && t.type === "warning",
      ),
    ).toBe(true);
  });

  it('PU-193b a save that changed nothing → "No changes to save" (info)', async () => {
    await mount(purchaseResponse({ cells: [unsaved] }));
    h.api.save.mockResolvedValue({
      success: true,
      changed: false,
      purchasePaperUpdatedAt: T0,
      deletedEntryIds: [],
      ignoredEntries: [],
      shortfallWarnings: [],
    });
    fireEvent.click(saveBtn());
    await waitFor(() =>
      expect(
        toasts().some(
          (t) => t.title === "No changes to save" && t.type === "info",
        ),
      ).toBe(true),
    );
  });

  it.each([
    ["stale token", STALE_TEXT],
    ["exhausted retries", RETRY_TEXT],
  ])(
    "PU-194 409 meaning the data changed (%s) → draft discarded, query refetched, error toast",
    async (_name, message) => {
      await mount(purchaseResponse({ cells: [unsaved] }));
      type(input(), "6");
      h.api.save.mockRejectedValue(apiError(409, { message }));
      fireEvent.click(saveBtn());
      await waitFor(() =>
        expect(
          toasts().some(
            (t) => t.title === "Purchase data changed" && t.type === "error",
          ),
        ).toBe(true),
      );
      await waitFor(() =>
        expect(h.api.getPaper.mock.calls.length).toBeGreaterThanOrEqual(2),
      );
      expect(hasUnsaved()).toBe(false);
    },
  );

  it("PU-195 400: edits kept, the message and its details are shown as a list, no reload", async () => {
    await mount(purchaseResponse({ cells: [unsaved] }));
    type(input(), "6");
    h.api.save.mockRejectedValue(
      apiError(400, {
        message: "Invalid purchase entries",
        details: [
          "Veh 1 / DistA (MILK) / BrandX 1L (NIGHT): purchased quantity 11 exceeds allocated quantity 10",
        ],
      }),
    );
    fireEvent.click(saveBtn());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Invalid purchase entries");
    expect(alert.textContent).toContain("exceeds allocated quantity 10");
    expect(hasUnsaved()).toBe(true);
    await settle();
    expect(h.api.getPaper).toHaveBeenCalledTimes(1);
  });

  it("PU-196 orphans: red list, Remove asks for confirmation, then sends entries [] + deletedEntryIds + the loaded token; disabled with unsaved edits; hidden when not editable", async () => {
    await mount(
      purchaseResponse({ cells: [unsaved], orphans: [{ entryId: 7 }] }),
    );
    expect(screen.getByText(/can no longer be shown on the grid/)).toBeTruthy();
    h.api.save.mockResolvedValue({
      success: true,
      changed: true,
      purchasePaperUpdatedAt: T1,
      deletedEntryIds: [7],
      ignoredEntries: [],
      shortfallWarnings: [],
    });
    fireEvent.click(btn("Remove"));
    fireEvent.click(btn("Confirm removal"));
    await waitFor(() => expect(h.api.save).toHaveBeenCalledTimes(1));
    expect(h.api.save.mock.calls[0][1]).toEqual({
      entries: [],
      expectedUpdatedAt: T0,
      deletedEntryIds: [7],
    });
    await waitFor(() =>
      expect(toasts().some((t) => t.title === "Entry removed")).toBe(true),
    );

    cleanup();
    await mount(
      purchaseResponse({ cells: [unsaved], orphans: [{ entryId: 7 }] }),
    );
    type(input(), "6");
    expect(btn("Remove").disabled).toBe(true);

    cleanup();
    await mount(
      purchaseResponse({
        status: "MORNING_SUBMITTED",
        cells: [unsaved],
        orphans: [{ entryId: 7 }],
      }),
    );
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("PU-197 no allocation: the sign-off button shows only when editable and sends the current token; signed-off and locked variants", async () => {
    await mount(purchaseResponse({ noAllocations: true }));
    h.api.signOffZeroAllocation.mockResolvedValue({
      success: true,
      changed: true,
      purchasePaperUpdatedAt: T1,
      signedOffAt: T1,
    });
    fireEvent.click(btn("Sign off: no purchases"));
    await waitFor(() =>
      expect(h.api.signOffZeroAllocation).toHaveBeenCalledTimes(1),
    );
    expect(h.api.signOffZeroAllocation.mock.calls[0]).toEqual([
      1,
      { expectedUpdatedAt: T0 },
    ]);
    await waitFor(() =>
      expect(
        toasts().some((t) => t.title === "Zero-allocation sign-off recorded"),
      ).toBe(true),
    );

    cleanup();
    await mount(purchaseResponse({ noAllocations: true, status: "DRAFT" }));
    expect(
      screen.queryByRole("button", { name: "Sign off: no purchases" }),
    ).toBeNull();
    expect(
      screen.getByText(/can be recorded once the night session is submitted/),
    ).toBeTruthy();

    cleanup();
    await mount(purchaseResponse({ noAllocations: true, signedOffAt: T1 }));
    expect(screen.getByText(/sign-off recorded on/i)).toBeTruthy();
  });

  it("PU-198 a cell with no allocation and no entry shows a dash and is not editable", async () => {
    await mount(
      purchaseResponse({
        cells: [unsaved, { vehicleId: 3, qty: 0, noMeta: true }],
      }),
    );
    expect(screen.queryByTestId("cell-3-NIGHT-product_1")).toBeNull();
    expect(screen.getByTestId("view-3-NIGHT-product_1").textContent).toBe("–");
    expect(screen.getByTestId("cell-1-NIGHT-product_1")).toBeTruthy();
  });

  it("PU-198b a saved entry whose allocation is gone is not editable; a non-editable paper has no editable cell", async () => {
    await mount(
      purchaseResponse({
        cells: [
          { vehicleId: 2, qty: 4, allocId: null, allocQty: null, entryId: 5 },
        ],
      }),
    );
    expect(screen.queryByTestId("cell-2-NIGHT-product_1")).toBeNull();
    cleanup();
    await mount(purchaseResponse({ status: "FINALIZED", cells: [unsaved] }));
    expect(screen.queryByTestId("cell-1-NIGHT-product_1")).toBeNull();
    expect(saveBtn().disabled).toBe(true);
  });

  it("PU-199 admin tools: hidden for an employee; recalculate needs REOPENED and a reason; purge is a two-step; all disabled with unsaved edits", async () => {
    await mount(purchaseResponse({ status: "REOPENED", cells: [unsaved] }));
    expect(screen.queryByText("Administrator tools")).toBeNull();

    cleanup();
    h.auth.role = "ADMIN";
    await mount(
      purchaseResponse({ status: "NIGHT_SUBMITTED", cells: [unsaved] }),
    );
    expect(btn("Recalculate rates").disabled).toBe(true);

    cleanup();
    await mount(purchaseResponse({ status: "REOPENED", cells: [unsaved] }));
    expect(btn("Recalculate rates").disabled).toBe(true); // no reason yet
    fireEvent.change(screen.getByLabelText(/Reason/), {
      target: { value: "rate fix" },
    });
    expect(btn("Recalculate rates").disabled).toBe(false);
    h.api.recalculateRates.mockResolvedValue({
      success: true,
      changed: false,
      purchasePaperUpdatedAt: T0,
      recalculatedEntries: 0,
    });
    fireEvent.click(btn("Recalculate rates"));
    await waitFor(() =>
      expect(h.api.recalculateRates).toHaveBeenCalledTimes(1),
    );
    expect(h.api.recalculateRates.mock.calls[0]).toEqual([
      1,
      { expectedUpdatedAt: T0, reason: "rate fix" },
    ]);

    h.api.save.mockResolvedValue({
      success: true,
      changed: true,
      purchasePaperUpdatedAt: T1,
      deletedEntryIds: [1, 2],
      ignoredEntries: [],
      shortfallWarnings: [],
    });
    fireEvent.click(btn("Purge all purchases"));
    fireEvent.click(btn(/Confirm: delete ALL purchases/));
    await waitFor(() => expect(h.api.save).toHaveBeenCalledTimes(1));
    expect(h.api.save.mock.calls[0][1]).toMatchObject({
      entries: [],
      expectedUpdatedAt: T0,
      purgeAll: true,
      purgeScope: "PAPER",
    });

    type(input(), "6");
    expect(btn("Re-evaluate tray types").disabled).toBe(true);
    expect(btn("Purge all purchases").disabled).toBe(true);
  });

  it("PU-200 focus / reconnect with unsaved edits: the purchase query is not refetched (a control query on the same client is)", async () => {
    const control = vi.fn().mockResolvedValue(1);
    function Control() {
      useQuery({ queryKey: ["control"], queryFn: control, staleTime: 0 });
      return null;
    }
    await mount(purchaseResponse({ cells: [unsaved] }), <Control />);
    type(input(), "6");
    await waitFor(() => expect(control).toHaveBeenCalledTimes(1));
    const before = h.api.getPaper.mock.calls.length;
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await waitFor(() => expect(control.mock.calls.length).toBeGreaterThan(1)); // the events do fire
    await settle();
    expect(h.api.getPaper.mock.calls.length).toBe(before);
    expect(input().value).toBe("6");
  });

  it('PU-201 409 "took too long, nothing was saved": edits kept, no reload, message shown, no "data changed" toast', async () => {
    await mount(purchaseResponse({ cells: [unsaved] }));
    type(input(), "6");
    h.api.save.mockRejectedValue(apiError(409, { message: TIMEOUT_TEXT }));
    fireEvent.click(saveBtn());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("took too long");
    expect(hasUnsaved()).toBe(true);
    expect(input().value).toBe("6");
    await settle();
    expect(h.api.getPaper).toHaveBeenCalledTimes(1);
    expect(toasts().some((t) => t.title === "Purchase data changed")).toBe(
      false,
    );
  });

  it("PU-202 409 with details (dairy return conflict): edits kept, no reload, message and details shown", async () => {
    await mount(purchaseResponse({ cells: [unsaved] }));
    type(input(), "6");
    h.api.save.mockRejectedValue(
      apiError(409, {
        message:
          "This change would leave returned trays higher than the outstanding balance. Correct the returns first, then repeat the change",
        details: [
          '2026-10-30, vehicle "Veh 1" NIGHT: 10 tray returned but only 6 outstanding',
        ],
      }),
    );
    fireEvent.click(saveBtn());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("outstanding balance");
    expect(alert.textContent).toContain("only 6 outstanding"); // assumes extractErrorMessage prints details[] (I-6)
    expect(hasUnsaved()).toBe(true);
    await settle();
    expect(h.api.getPaper).toHaveBeenCalledTimes(1);
    expect(toasts().some((t) => t.title === "Purchase data changed")).toBe(
      false,
    );
  });

  it("PU-203 retry after a timeout 409 sends the same payload with the same token", async () => {
    await mount(purchaseResponse({ cells: [unsaved] }));
    type(input(), "6");
    h.api.save.mockRejectedValueOnce(apiError(409, { message: TIMEOUT_TEXT }));
    fireEvent.click(saveBtn());
    await screen.findByRole("alert");
    h.api.save.mockResolvedValueOnce({
      success: true,
      changed: true,
      purchasePaperUpdatedAt: T1,
      deletedEntryIds: [],
      ignoredEntries: [],
      shortfallWarnings: [],
    });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(h.api.save).toHaveBeenCalledTimes(2));
    expect(h.api.save.mock.calls[1]).toEqual(h.api.save.mock.calls[0]);
    expect(h.api.save.mock.calls[1][1].expectedUpdatedAt).toBe(T0);
  });
});
