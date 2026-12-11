// @vitest-environment jsdom
/**
 * Paper UI: PropagationCard dismiss form (second-pass review).  Scenario: N-U5   (spec: PA-10.6, PA-16.8)
 * Same wiring as paper.scenario.ui-components.spec.tsx.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "@/features/auth/store/authStore";

import PapersPage from "../pages/PapersPage";
import {
  contextShowing,
  currentResponse,
  paperResponse,
} from "./paper-ui.harness";
import type { PaperContextValue } from "../context/PaperContext";

const h = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock("../context/PaperContext", () => ({ usePaperContext: () => h.ctx }));
vi.mock("../api/paper.api", () => ({ paperApi: { getReadiness: vi.fn() } }));
vi.mock("@/features/masters/shared/components/MasterSection", async () => ({
  MasterSection: (await import("./paper-ui.harness")).MasterSectionStub,
}));

function renderPage(
  ctx: PaperContextValue,
  role: "ADMIN" | "EMPLOYEE" = "ADMIN",
) {
  h.ctx = ctx;
  useAuthStore.setState({
    user: { id: 1, username: "u", role } as never,
    isAuthenticated: true,
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <PapersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.resetAllMocks());
afterEach(() => cleanup());

describe("N-U5 dismiss form", () => {
  const failed = () =>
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
  const LABEL = "Reason for dismissing the failed updates (required)";

  it("N-U5 an empty reason cannot be confirmed; the reason is sent trimmed; a failure keeps the form and the text; a success closes it", async () => {
    const r = failed();
    const ctx = contextShowing(r, currentResponse({ delivery: r }));
    (ctx.dismissPropagation as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    renderPage(ctx, "ADMIN");

    fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Confirm dismiss" }),
    );
    expect(ctx.dismissPropagation).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(LABEL), {
      target: { value: "  accepted  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm dismiss" }));
    await waitFor(() =>
      expect(ctx.dismissPropagation).toHaveBeenCalledWith("accepted"),
    );
    expect((screen.getByLabelText(LABEL) as HTMLTextAreaElement).value).toBe(
      "  accepted  ",
    );

    fireEvent.click(screen.getByRole("button", { name: "Confirm dismiss" }));
    await waitFor(() => expect(screen.queryByLabelText(LABEL)).toBeNull());
    expect(ctx.dismissPropagation).toHaveBeenCalledTimes(2);
  });
});
