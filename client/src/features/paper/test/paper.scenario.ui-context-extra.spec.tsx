// @vitest-environment jsdom
/**
 * Paper UI: PaperContext, additional coverage (second-pass review).  Scenarios: N-U2, N-U3
 * (spec: PA-5.1, PA-5.2, PA-16.6)
 */
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { paperApi } from "../api/paper.api";
import { PaperProvider, usePaperContext } from "../context/PaperContext";
import {
  DATES,
  currentResponse,
  emptyPropagation,
  listResponse,
  paperApiError,
  paperResponse,
} from "./paper-ui.harness";

vi.mock("../api/paper.api", () => ({
  paperApi: {
    getAll: vi.fn(),
    getCurrent: vi.fn(),
    getById: vi.fn(),
    getByDate: vi.fn(),
    getPropagation: vi.fn(),
  },
}));
const api = vi.mocked(paperApi);

async function mount(
  current = currentResponse({
    delivery: paperResponse({ id: 7, status: "NIGHT_SUBMITTED" }),
  }),
) {
  api.getCurrent.mockResolvedValue(current);
  api.getAll.mockResolvedValue(listResponse([]));
  const hook = renderHook(() => usePaperContext(), { wrapper: PaperProvider });
  await waitFor(() => {
    expect(hook.result.current.current).not.toBeNull();
    expect(hook.result.current.isLoading).toBe(false);
  });
  return hook;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("N-U2 selectDate", () => {
  it("N-U2a the date already on screen is not looked up again", async () => {
    const { result } = await mount();
    await act(async () => {
      await result.current.selectDate(DATES.delivery);
    });
    expect(api.getByDate).not.toHaveBeenCalled();
  });

  it("N-U2b another date is looked up on the server (not in the paged list) and shown", async () => {
    const { result } = await mount();
    api.getByDate.mockResolvedValue(
      paperResponse({ id: 3, saleDate: "2097-03-01" }),
    );
    await act(async () => {
      await result.current.selectDate("2097-03-01");
    });
    expect(api.getByDate).toHaveBeenCalledWith("2097-03-01");
    expect(result.current.selectedPaperId).toBe(3);
    expect(result.current.selectedSaleDate).toBe("2097-03-01");
  });

  it("N-U2c a 404 means 'no paper for that date': nothing selected, the date kept, NO error (PA-5.2)", async () => {
    const { result } = await mount();
    api.getByDate.mockRejectedValue(
      paperApiError(404, "Order paper not found"),
    );
    await act(async () => {
      await result.current.selectDate("2097-03-02");
    });
    expect(result.current.selectedPaper).toBeNull();
    expect(result.current.selectedPaperId).toBeNull();
    expect(result.current.selectedSaleDate).toBe("2097-03-02");
    expect(result.current.error).toBeNull();
  });

  it("N-U2d any other failure is an error and keeps the paper that was on screen", async () => {
    const { result } = await mount();
    api.getByDate.mockRejectedValue(paperApiError(500, "x"));
    await act(async () => {
      await result.current.selectDate("2097-03-02");
    });
    expect(result.current.error).toContain("Failed to load paper");
    expect(result.current.selectedPaperId).toBe(7);
  });
});

describe("N-U3 a failed propagation poll", () => {
  it("N-U3 is only logged: no error is shown and polling carries on to the final state (PA-16.6)", async () => {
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
    for (let i = 0; i < 5; i++)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

    api.getPropagation
      .mockRejectedValueOnce(paperApiError(500, "x"))
      .mockResolvedValueOnce({
        ...emptyPropagation,
        status: "COMPLETE",
        done: 2,
      });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(api.getPropagation).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
    expect(result.current.selectedPaperPropagation?.status).toBe("IN_PROGRESS");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(api.getPropagation).toHaveBeenCalledTimes(2);
    expect(result.current.selectedPaperPropagation?.status).toBe("COMPLETE");
  });
});
