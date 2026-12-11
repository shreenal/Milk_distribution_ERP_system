// @vitest-environment jsdom
/**
 * Vehicle Allocation – frontend contract (VA-14), through the real page, hooks and grid column logic.
 * Scenarios: V-170 .. V-179
 *
 * Replaced: `vehicleAllocationApi` (isTimeoutConflict stays real), the paper context, the toast and `ag-grid-react`
 * (a stub that evaluates the real column definitions). Real: VehicleAllocationPage, useVehicleAllocation,
 * useSaveVehicleAllocation, useReconcileVehicleAllocation, VehicleAllocationStatus, a real QueryClient.
 * Place in src/features/paper/modules/sheet-level/vehicle-allocation/test/ (imports ../pages and ../api).
 */
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import {
  act,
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

import { vehicleAllocationApi } from "../api/vehicle-allocation.api";
import { toast } from "@/shared/components/ui/toast";
import VehicleAllocationPage from "../pages/VehicleAllocationPage";
import {
  T0,
  T1,
  apiError,
  invalidRow,
  vaResponse,
} from "./vehicle-allocation-ui.harness";

vi.mock("@/features/paper/context", () => ({
  usePaperContext: () => ({ selectedPaperId: 7 }),
}));
vi.mock("@/shared/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("ag-grid-react", async () => {
  const h = await import("./vehicle-allocation-ui.harness");
  return { AgGridReact: h.VaAgGridStub };
});
vi.mock("../api/vehicle-allocation.api", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../api/vehicle-allocation.api")>();
  return {
    ...actual,
    vehicleAllocationApi: {
      getPaper: vi.fn(),
      save: vi.fn(),
      reconcile: vi.fn(),
    },
  };
});

const api = vehicleAllocationApi as unknown as {
  getPaper: Mock;
  save: Mock;
  reconcile: Mock;
};
const toastAdd = toast.add as unknown as Mock;

const WRITE_OK = {
  success: true,
  changed: true,
  vehicleAllocationPaperUpdatedAt: T1,
  flaggedAnomalies: 0,
  reconciledAnomalies: 0,
};

function renderPage(response = vaResponse(), extra?: React.ReactNode) {
  api.getPaper.mockResolvedValue(response);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <VehicleAllocationPage />
      {extra}
    </QueryClientProvider>,
  );
  return { ...utils, queryClient };
}

const cell = (vehicleId: number) =>
  screen.getByTestId(`cell-${vehicleId}-product_1`);
const loaded = () => screen.findByTestId("cell-1-product_1");
const edit = (vehicleId: number, value: string) =>
  fireEvent.change(cell(vehicleId), { target: { value } });
const clickSave = () =>
  fireEvent.click(screen.getByRole("button", { name: "Save Allocation" }));

describe("Vehicle Allocation UI", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("V-170 the save carries the token captured at load (null stays null), with or without edits", async () => {
    renderPage(vaResponse({ token: null }));
    await loaded();
    api.save.mockResolvedValue(WRITE_OK);
    edit(2, "3");
    clickSave();
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1));
    expect(api.save.mock.calls[0][1].expectedUpdatedAt).toBeNull();
  });

  it("V-170b a save without edits uses the loaded token", async () => {
    renderPage(vaResponse({ token: T0 }));
    await loaded();
    api.save.mockResolvedValue({ ...WRITE_OK, changed: false });
    clickSave();
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1));
    expect(api.save.mock.calls[0][1].expectedUpdatedAt).toBe(T0);
  });

  it("V-171 warnings, incomplete quantities and the Ready / Not ready badge come from the response", async () => {
    renderPage(
      vaResponse({
        ready: false,
        stale: [invalidRow],
        anomalies: [
          {
            id: 1,
            message:
              "Veh 4 / DistA (MILK) / BrandX 1L: 3 was removed because the vehicle is no longer active.",
          },
        ],
        lines: [
          {
            distributorId: 1,
            distributorName: "DistA",
            category: "MILK",
            productId: 1,
            productName: "BrandX 1L",
            field: "product_1",
            requiredQty: 10,
            allocatedQty: 4,
            isComplete: false,
          },
        ],
      }),
    );
    await loaded();
    expect(screen.getByText("Not ready to submit")).toBeTruthy();
    expect(screen.getByText("Quantities not fully allocated")).toBeTruthy();
    expect(screen.getByText(/required 10, allocated 4/)).toBeTruthy();
    expect(screen.getByText(invalidRow.message)).toBeTruthy();
    expect(screen.getByText(/3 was removed because/)).toBeTruthy();
  });

  it("V-171b ready submission shows 'Ready to submit'", async () => {
    renderPage(vaResponse({ ready: true }));
    await loaded();
    expect(screen.getByText("Ready to submit")).toBeTruthy();
  });

  it("V-172 whole session in one request: cleared cell sent as explicit 0, 0 -> 0 cells left out, one request per click", async () => {
    renderPage(vaResponse({ cells: { 1: 5, 2: 0, 3: 0 } }));
    await loaded();
    api.save.mockResolvedValue(WRITE_OK);
    edit(1, ""); // cleared
    edit(2, "4");
    clickSave();
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1));
    const payload = api.save.mock.calls[0][1];
    expect(payload).toMatchObject({
      session: "NIGHT",
      expectedUpdatedAt: T0,
      confirmDeletions: false,
    });
    expect(payload.allocations).toEqual([
      {
        vehicleId: 1,
        distributorId: 1,
        category: "MILK",
        productId: 1,
        allocatedQty: 0,
      },
      {
        vehicleId: 2,
        distributorId: 1,
        category: "MILK",
        productId: 1,
        allocatedQty: 4,
      },
    ]);
  });

  it("V-173 droppedAllocations answer → confirmation box; Confirm resends with confirmDeletions: true and the same token", async () => {
    renderPage();
    await loaded();
    edit(2, "3");
    api.save.mockRejectedValueOnce(
      apiError(400, {
        message: "Saving would remove existing vehicle allocations",
        droppedAllocations: [
          {
            vehicleId: 9,
            vehicleName: "Veh 9",
            distributorId: 1,
            distributorName: "DistA",
            category: "MILK",
            productId: 1,
            productName: "BrandX 1L",
            allocatedQty: 2,
          },
        ],
        vehicleAllocationPaperUpdatedAt: T0,
      }),
    );
    clickSave();
    expect(await screen.findByText(/Veh 9 \/ DistA/)).toBeTruthy();
    api.save.mockResolvedValueOnce(WRITE_OK);
    fireEvent.click(screen.getByRole("button", { name: "Confirm and Save" }));
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(2));
    expect(api.save.mock.calls[1][1]).toMatchObject({
      confirmDeletions: true,
      expectedUpdatedAt: T0,
    });
  });

  it("V-174 a successful save clears the draft and refetches (the new token arrives by refetch)", async () => {
    renderPage();
    await loaded();
    api.save.mockResolvedValue(WRITE_OK);
    edit(2, "3");
    clickSave();
    await waitFor(() => expect(api.getPaper).toHaveBeenCalledTimes(2));
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Allocation saved", type: "success" }),
    );
    await waitFor(() => expect((cell(2) as HTMLInputElement).value).toBe("0"));
  });

  it("V-175 409 'changed' discards the edits and reloads; 400 keeps the edits and shows the message", async () => {
    renderPage();
    await loaded();
    edit(2, "3");
    api.save.mockRejectedValueOnce(
      apiError(409, {
        message:
          "Vehicle allocation data has changed since you last loaded it.",
      }),
    );
    clickSave();
    await waitFor(() => expect(api.getPaper).toHaveBeenCalledTimes(2));
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Allocation changed" }),
    );
    await waitFor(() => expect((cell(2) as HTMLInputElement).value).toBe("0"));

    edit(2, "3");
    api.save.mockRejectedValueOnce(
      apiError(400, {
        message: "Invalid product allocations",
        details: ["DistA does not have an active link to BrandX 1L"],
      }),
    );
    clickSave();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Invalid product allocations");
    expect((cell(2) as HTMLInputElement).value).toBe("3");
    expect(api.getPaper).toHaveBeenCalledTimes(2);
  });

  it("V-176 Reconcile is offered only when editable, an invalid / flagged item is shown and there are no unsaved edits", async () => {
    const first = renderPage(vaResponse({ stale: [invalidRow] }));
    await loaded();
    expect(screen.getByRole("button", { name: "Reconcile" })).toBeTruthy();
    first.unmount();

    renderPage(
      vaResponse({
        stale: [invalidRow],
        editable: false,
        status: "NIGHT_SUBMITTED",
      }),
    );
    await screen.findByTestId("cell-1-product_1");
    expect(screen.queryByRole("button", { name: "Reconcile" })).toBeNull();
    expect(screen.getByText(invalidRow.message)).toBeTruthy(); // the warning stays visible
  });

  it("V-177 timeout 409 keeps the edits, does not reload, shows the message", async () => {
    renderPage();
    await loaded();
    edit(2, "3");
    api.save.mockRejectedValueOnce(
      apiError(409, {
        message:
          "The request took too long and nothing was saved. Please retry.",
      }),
    );
    clickSave();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("took too long");
    expect((cell(2) as HTMLInputElement).value).toBe("3");
    expect(api.getPaper).toHaveBeenCalledTimes(1);
  });

  it("V-178 window focus / network reconnect with unsaved edits do not refetch (a control query on the same client does)", async () => {
    let controlFetches = 0;
    function Control() {
      useQuery({
        queryKey: ["control"],
        queryFn: async () => ++controlFetches,
      });
      return null;
    }
    renderPage(vaResponse(), <Control />);
    await loaded();
    await waitFor(() => expect(controlFetches).toBe(1));
    edit(2, "3");
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await waitFor(() => expect(controlFetches).toBeGreaterThan(1)); // proves the events fire
    expect(api.getPaper).toHaveBeenCalledTimes(1);
    expect((cell(2) as HTMLInputElement).value).toBe("3");
  });

  it("V-179 with unsaved edits Reconcile is hidden until the draft is saved or discarded", async () => {
    renderPage(vaResponse({ stale: [invalidRow] }));
    await loaded();
    expect(screen.getByRole("button", { name: "Reconcile" })).toBeTruthy();
    edit(2, "3");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Reconcile" })).toBeNull(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(
      await screen.findByRole("button", { name: "Reconcile" }),
    ).toBeTruthy();
  });
});
