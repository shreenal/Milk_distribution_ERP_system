// @vitest-environment jsdom
/**
 * Orders UI scenarios.
 * Scenarios: S-140, S-141, S-144, S-145, S-146   (spec: OD-4.4, OD-7.13, OD-12.10)
 *
 * The page is rendered with its real hooks, real OrdersGrid and a real QueryClient. Only the network
 * module (ordersApi), the toast, the paper context and AG Grid itself are replaced.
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

import { ordersApi } from "../api/orders.api";
import OrdersPage from "../pages/OrdersPage";
import {
  T0,
  T1,
  T2,
  apiError,
  availableProduct,
  sheetResponse,
  type RowSpec,
} from "./orders-ui.harness";

vi.mock("@/features/paper/context", () => ({
  usePaperContext: () => ({ selectedSheetId: 1 }),
}));
vi.mock("@/shared/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("../api/orders.api", () => ({
  ordersApi: {
    getSheet: vi.fn(),
    getAvailableProducts: vi.fn(),
    saveNightEntries: vi.fn(),
    saveMorningEntries: vi.fn(),
    addProduct: vi.fn(),
    removeProduct: vi.fn(),
  },
}));
vi.mock("ag-grid-react", async () => ({
  AgGridReact: (await import("./orders-ui.harness")).AgGridStub,
}));

const api = vi.mocked(ordersApi);
const toastAdd = vi.mocked(toast.add);

const STALE =
  "Order data has changed since you last loaded it. Please refresh and re-apply your changes before saving again.";
const RACE =
  "Another save changed this sheet at the same time. Please reload and retry.";
const EXHAUSTED =
  "Your request conflicted with another update and could not be completed. Please retry.";
const TIMEOUT =
  "The request took too long and nothing was saved. Please retry.";

/** First call gets the first response, and so on; the last one repeats for any further refetch. */
function queueSheets(...responses: ReturnType<typeof sheetResponse>[]) {
  responses.forEach((r) => api.getSheet.mockResolvedValueOnce(r));
  api.getSheet.mockResolvedValue(responses[responses.length - 1]);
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
      <OrdersPage />
    </QueryClientProvider>,
  );
  return queryClient;
}

const cell = async (clientId: number, productId: number) =>
  (await screen.findByTestId(
    `cell-${clientId}-product_${productId}`,
  )) as HTMLElement;
const input = async (clientId: number, productId: number) =>
  (await cell(clientId, productId)) as HTMLInputElement;
const typeInto = async (clientId: number, productId: number, value: string) =>
  fireEvent.change(await input(clientId, productId), { target: { value } });
const clickSave = async (name = "Save Night Orders") =>
  fireEvent.click(await screen.findByRole("button", { name }));
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });

beforeEach(() => {
  vi.resetAllMocks();
  api.getAvailableProducts.mockImplementation(async (category: string) =>
    category === "MILK"
      ? [availableProduct(1), availableProduct(2), availableProduct(3)]
      : [availableProduct(4)],
  );
});
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
});

// ---------------------------------------------------------------------------
describe("S-140 product selector", () => {
  const optionValues = (select: HTMLElement) =>
    within(select)
      .getAllByRole("option")
      .map((o) => (o as HTMLOptionElement).value);

  it("S-140 products already a column of the sheet are not offered; others are", async () => {
    queueSheets(sheetResponse({ status: "DRAFT", milkProducts: [1] }));
    renderPage();
    const [milkSelect, nonMilkSelect] = await screen.findAllByRole("combobox");
    await waitFor(() => expect(optionValues(milkSelect)).toContain("2")); // catalog has loaded
    expect(optionValues(milkSelect)).toEqual(["", "2", "3"]); // 1 is on the sheet, so hidden
    expect(optionValues(nonMilkSelect)).toEqual(["", "4"]);
  });

  it("S-140 after a product is added it disappears from the selector, and the add used the current token", async () => {
    queueSheets(sheetResponse({ status: "DRAFT", milkProducts: [1] }));
    api.addProduct.mockResolvedValueOnce(
      sheetResponse({ status: "DRAFT", milkProducts: [1, 2], token: T1 }),
    );
    renderPage();
    const [milkSelect] = await screen.findAllByRole("combobox");
    await waitFor(() => expect(optionValues(milkSelect)).toContain("2"));

    fireEvent.change(milkSelect, { target: { value: "2" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Add" })[0]);

    await waitFor(() =>
      expect(api.addProduct).toHaveBeenCalledWith(1, {
        productId: 2,
        expectedUpdatedAt: T0,
      }),
    );
    await waitFor(() =>
      expect(optionValues(screen.getAllByRole("combobox")[0])).toEqual([
        "",
        "3",
      ]),
    );
  });

  it("S-140 outside DRAFT no selector is offered at all", async () => {
    queueSheets(sheetResponse({ status: "NIGHT_SUBMITTED" }));
    renderPage();
    await cell(10, 1);
    expect(screen.queryAllByRole("combobox")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
describe("S-141 REOPENED grid", () => {
  // client 10 has a line for product 1 (quantity 0) and NO line for product 2
  const rows: RowSpec[] = [{ clientId: 10, qty: { 1: 0 } }];

  it("S-141 REOPENED: cells with a line (including 0) are editable; cells with no line are not", async () => {
    queueSheets(
      sheetResponse({ status: "REOPENED", milkProducts: [1, 2], rows }),
    );
    renderPage();
    expect((await cell(10, 1)).tagName).toBe("INPUT"); // line with 0
    expect((await cell(10, 2)).tagName).toBe("SPAN"); // no line
  });

  it("S-141 REOPENED: the pinned total row is never editable", async () => {
    queueSheets(sheetResponse({ status: "REOPENED", milkProducts: [1], rows }));
    renderPage();
    await cell(10, 1);
    expect((await screen.findByTestId("cell-0-product_1")).tagName).toBe(
      "SPAN",
    );
  });

  it.each(["DRAFT", "NIGHT_SUBMITTED"])(
    "S-141 %s: cells with no line stay editable (lines can still be created)",
    async (status) => {
      queueSheets(sheetResponse({ status, milkProducts: [1, 2], rows }));
      renderPage();
      expect((await cell(10, 2)).tagName).toBe("INPUT");
    },
  );

  it("S-141 a sheet that is not editable (FINALIZED) has no editable cell", async () => {
    queueSheets(
      sheetResponse({
        status: "FINALIZED",
        editable: false,
        milkProducts: [1, 2],
        rows,
      }),
    );
    renderPage();
    expect((await cell(10, 1)).tagName).toBe("SPAN");
  });
});

// ---------------------------------------------------------------------------
describe("S-144 / S-145 save conflicts", () => {
  it("S-144 'took too long, nothing was saved' (409): edits are kept, the sheet is NOT reloaded, same token on retry", async () => {
    queueSheets(
      sheetResponse({
        status: "DRAFT",
        token: T0,
        rows: [{ clientId: 10, qty: { 1: 2 } }],
      }),
    );
    api.saveNightEntries
      .mockRejectedValueOnce(apiError(409, TIMEOUT))
      .mockResolvedValueOnce({
        success: true,
        message: "Night entries saved successfully",
        itemsUpdatedAt: T1,
      });
    renderPage();

    await typeInto(10, 1, "5");
    await clickSave();
    await waitFor(() =>
      expect(toastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "error",
          title: "Night orders not saved",
        }),
      ),
    );
    await settle();

    expect(api.getSheet).toHaveBeenCalledTimes(1); // no reload
    expect((await input(10, 1)).value).toBe("5"); // edit kept
    expect(api.saveNightEntries).toHaveBeenLastCalledWith(
      1,
      [{ clientId: 10, productId: 1, orderedQty: 5 }],
      T0,
    );

    await clickSave(); // user retries as-is
    await waitFor(() => expect(api.saveNightEntries).toHaveBeenCalledTimes(2));
    expect(api.saveNightEntries).toHaveBeenLastCalledWith(
      1,
      [{ clientId: 10, productId: 1, orderedQty: 5 }],
      T0,
    );
  });

  it.each([
    ["stale token", STALE],
    ["unique-key race", RACE],
    ["exhausted retry", EXHAUSTED],
  ])(
    "S-145 %s (409): edits are cleared and the sheet is reloaded with the current token",
    async (_name, message) => {
      queueSheets(
        sheetResponse({
          status: "DRAFT",
          token: T0,
          rows: [{ clientId: 10, qty: { 1: 2 } }],
        }),
        sheetResponse({
          status: "DRAFT",
          token: T1,
          rows: [{ clientId: 10, qty: { 1: 3 } }],
        }), // changed by someone else
      );
      api.saveNightEntries
        .mockRejectedValueOnce(apiError(409, message))
        .mockResolvedValueOnce({
          success: true,
          message: "Night entries saved successfully",
          itemsUpdatedAt: T2,
        });
      renderPage();

      await typeInto(10, 1, "5");
      await clickSave();

      await waitFor(() => expect(api.getSheet).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(toastAdd).toHaveBeenCalledWith(
          expect.objectContaining({ type: "error" }),
        ),
      );
      await waitFor(async () => expect((await input(10, 1)).value).toBe("3")); // edit gone, fresh data shown

      await typeInto(10, 1, "7");
      await clickSave();
      await waitFor(() =>
        expect(api.saveNightEntries).toHaveBeenCalledTimes(2),
      );
      expect(api.saveNightEntries).toHaveBeenLastCalledWith(
        1,
        [{ clientId: 10, productId: 1, orderedQty: 7 }],
        T1,
      );
    },
  );
});

// ---------------------------------------------------------------------------
describe("S-146 no background refetch", () => {
  it("S-146 window focus and network reconnect with unsaved edits: sheet not refetched, edit and token unchanged", async () => {
    queueSheets(
      sheetResponse({
        status: "DRAFT",
        token: T0,
        rows: [{ clientId: 10, qty: { 1: 2 } }],
      }),
    );
    api.saveNightEntries.mockResolvedValue({
      success: true,
      message: "Night entries saved successfully",
      itemsUpdatedAt: T1,
    });
    const queryClient = renderPage();

    // Control: an ordinary query on the same client DOES refetch on focus / reconnect, so the events below are effective.
    const probe = vi.fn().mockResolvedValue(1);
    const unsubscribe = new QueryObserver(queryClient, {
      queryKey: ["probe"],
      queryFn: probe,
    }).subscribe(() => undefined);
    await waitFor(() => expect(probe).toHaveBeenCalledTimes(1));

    await typeInto(10, 1, "5");
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await settle();

    await waitFor(() => expect(probe.mock.calls.length).toBeGreaterThan(1)); // control refetched
    unsubscribe();

    expect(api.getSheet).toHaveBeenCalledTimes(1); // the Orders sheet did not
    expect((await input(10, 1)).value).toBe("5");
    await clickSave();
    await waitFor(() => expect(api.saveNightEntries).toHaveBeenCalledTimes(1));
    expect(api.saveNightEntries).toHaveBeenLastCalledWith(
      1,
      [{ clientId: 10, productId: 1, orderedQty: 5 }],
      T0,
    );
  });
});
