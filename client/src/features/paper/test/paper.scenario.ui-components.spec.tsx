// @vitest-environment jsdom
/**
 * Paper UI: what the Daily Paper page offers and shows.
 * Scenarios: P-FE-2, P-FE-3, P-FE-5 (display), P-FE-6 (display), P-FE-10 (form), P-FE-12, P-FE-13 (display)
 * (spec: PA-4, PA-4.8, PA-8.9, PA-10.6, PA-16, PA-17.5, PA-19)
 *
 * The page and its cards are rendered for real; the paper context, the paper API (readiness only) and MasterSection
 * (another feature) are replaced. The context is a plain object, so each test states exactly what the user would see.
 *
 * Blockers (it.todo, see PAPER_TEST_COVERAGE.md): PA-16.3 requiredActions -> Purchase sign-off button (Purchase page not
 * provided; ReadinessResult ignores requiredActions) and PA-16.4 display of details[] (PaperLayout not provided).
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
import type { ReactElement } from "react";
import { paperApi } from "../api/paper.api";
import RoutesCard from "../components/RoutesCard";
import PapersPage from "../pages/PapersPage";
import {
  DATES,
  contextShowing,
  currentResponse,
  makeContext,
  paperResponse,
  progressResponse,
  sheet,
} from "./paper-ui.harness";
import type { PaperContextValue } from "../context/PaperContext";

const h = vi.hoisted(() => ({ ctx: null as unknown }));

vi.mock("../context/PaperContext", () => ({ usePaperContext: () => h.ctx }));
vi.mock("../api/paper.api", () => ({
  paperApi: { getReadiness: vi.fn(), getProgress: vi.fn() },
}));
vi.mock("@/features/masters/shared/components/MasterSection", async () => ({
  MasterSection: (await import("./paper-ui.harness")).MasterSectionStub,
}));

const api = vi.mocked(paperApi);

function setRole(role: "ADMIN" | "EMPLOYEE") {
  useAuthStore.setState({
    user: { id: 1, username: "u", role } as never,
    isAuthenticated: true,
  });
}

function renderPage(
  ctx: PaperContextValue,
  role: "ADMIN" | "EMPLOYEE" = "ADMIN",
) {
  h.ctx = ctx;
  setRole(role);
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

// RoutesCard on its own needs a query client too (it reads progress, PA-5.9).
function withQuery(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

const isDisabled = (el: HTMLElement) =>
  el.hasAttribute("disabled") ||
  el.getAttribute("aria-disabled") === "true" ||
  el.hasAttribute("data-disabled");

beforeEach(() => {
  vi.resetAllMocks();
  api.getProgress.mockResolvedValue(progressResponse());
});
afterEach(() => cleanup());

// ---------------------------------------------------------------------------
describe("P-FE-2 / P-FE-3 generate and backfill offers", () => {
  const delivery = () => paperResponse({ id: 7, status: "NIGHT_SUBMITTED" });
  const ordering = () =>
    paperResponse({ id: 8, status: "DRAFT", saleDate: DATES.ordering });

  it("P-FE-2a ordering is null: 'Generate paper' is offered and calls createPaper with no arguments", async () => {
    const ctx = contextShowing(
      delivery(),
      currentResponse({ delivery: delivery(), ordering: null }),
    );
    renderPage(ctx);
    fireEvent.click(
      await screen.findByRole("button", { name: "Generate paper" }),
    );
    expect(ctx.createPaper).toHaveBeenCalledTimes(1);
    expect(ctx.createPaper).toHaveBeenCalledWith();
  });

  it("P-FE-2b ordering exists: no generate button", async () => {
    renderPage(
      contextShowing(
        delivery(),
        currentResponse({ delivery: delivery(), ordering: ordering() }),
      ),
    );
    await screen.findByText("Morning operations");
    expect(screen.queryByRole("button", { name: "Generate paper" })).toBeNull();
  });

  it("P-FE-3a delivery is null, ADMIN: backfill is offered; the reason is required; date and trimmed reason are sent", async () => {
    const ctx = contextShowing(
      ordering(),
      currentResponse({ delivery: null, ordering: ordering() }),
    );
    renderPage(ctx, "ADMIN");
    const confirm = await screen.findByRole("button", {
      name: "Generate past paper",
    });

    fireEvent.click(confirm); // no reason yet
    expect(ctx.createPaper).not.toHaveBeenCalled();

    fireEvent.change(
      screen.getByLabelText("Reason for generating this past paper (required)"),
      { target: { value: "  missed  " } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Generate past paper" }),
    );
    await waitFor(() =>
      expect(ctx.createPaper).toHaveBeenCalledWith(DATES.delivery, "missed"),
    );
  });

  it("P-FE-3b delivery is null, EMPLOYEE: no backfill, a notice says an admin must generate it", async () => {
    renderPage(
      contextShowing(
        ordering(),
        currentResponse({ delivery: null, ordering: ordering() }),
      ),
      "EMPLOYEE",
    );
    expect(
      await screen.findByText(
        "There is no paper for today's deliveries. An admin must generate it.",
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Generate past paper" }),
    ).toBeNull();
  });

  // PA-4.8: the backend allows a backfill of any missing past sale date at any
  // time (ADMIN + reason), not only when today's paper was never generated.
  it("P-FE-3c delivery exists: an ADMIN can still backfill a missed past paper", async () => {
    const ctx = contextShowing(
      delivery(),
      currentResponse({ delivery: delivery(), ordering: ordering() }),
    );
    renderPage(ctx, "ADMIN");
    await screen.findByText("Morning operations");

    const backfill = screen.queryByRole("button", {
      name: "Generate past paper",
    });
    expect(backfill).not.toBeNull();

    fireEvent.click(backfill!);
    expect(
      screen.getByLabelText("Reason for generating this past paper (required)"),
    ).toBeTruthy();
    expect(ctx.createPaper).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
describe("P-FE-5 finalize warnings on screen", () => {
  const finalized = () => paperResponse({ id: 7, status: "FINALIZED" });
  const cur = () => currentResponse({ delivery: finalized(), ordering: null });

  it("P-FE-5a warnings for this paper are listed under 'Finalized with warnings'", async () => {
    renderPage(
      contextShowing(finalized(), cur(), {
        finalizeWarnings: {
          paperId: 7,
          warnings: ["Cash settlement: Route A cash mismatch"],
        },
      }),
    );
    expect(await screen.findByText("Finalized with warnings")).toBeTruthy();
    expect(
      screen.getByText("Cash settlement: Route A cash mismatch"),
    ).toBeTruthy();
  });

  it("P-FE-5b warnings of another paper are never shown", async () => {
    renderPage(
      contextShowing(finalized(), cur(), {
        finalizeWarnings: { paperId: 99, warnings: ["Cash settlement: x"] },
      }),
    );
    await screen.findByText("Paper finalized");
    expect(screen.queryByText("Finalized with warnings")).toBeNull();
  });

  it("P-FE-5c once the paper is no longer FINALIZED (reopened) the warnings are not shown", async () => {
    const reopened = paperResponse({ id: 7, status: "REOPENED" });
    renderPage(
      contextShowing(reopened, currentResponse({ delivery: reopened }), {
        finalizeWarnings: { paperId: 7, warnings: ["Cash settlement: x"] },
      }),
    );
    await screen.findByText("Paper reopened");
    expect(screen.queryByText("Finalized with warnings")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
describe("P-FE-6 propagation on screen", () => {
  it("P-FE-6a IN_PROGRESS: 'later days are updating' message with the remaining count", async () => {
    const r = paperResponse({
      id: 7,
      status: "FINALIZED",
      propagation: { status: "IN_PROGRESS", pending: 2, processing: 1 },
    });
    renderPage(contextShowing(r, currentResponse({ delivery: r })));
    expect(
      await screen.findByText(
        "Downstream tray updates are still running (3 remaining).",
      ),
    ).toBeTruthy();
  });

  it("P-FE-6b FAILED: every failure is listed; an ADMIN can retry or dismiss", async () => {
    const r = paperResponse({
      id: 7,
      status: "FINALIZED",
      propagation: {
        status: "FAILED",
        failed: 2,
        failures: [
          {
            id: 1,
            type: "CLIENT_TRAYS_FORWARD",
            attempts: 5,
            last_error: "Return discrepancy: Client X",
            updated_at: "2097-03-10T00:00:00Z",
          },
          {
            id: 2,
            type: "DAIRY_TRAYS_FORWARD",
            attempts: 5,
            last_error: null,
            updated_at: "2097-03-10T00:00:00Z",
          },
        ],
      },
    });
    const ctx = contextShowing(r, currentResponse({ delivery: r }));
    renderPage(ctx, "ADMIN");
    expect(await screen.findByText("CLIENT_TRAYS_FORWARD")).toBeTruthy();
    expect(screen.getByText("Return discrepancy: Client X")).toBeTruthy();
    expect(screen.getByText("DAIRY_TRAYS_FORWARD")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry propagation" }));
    expect(ctx.retryPropagation).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Dismiss" })).toBeTruthy();
  });

  it("P-FE-6c FAILED, EMPLOYEE: no retry or dismiss, a hint says an admin must act", async () => {
    const r = paperResponse({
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
    renderPage(contextShowing(r, currentResponse({ delivery: r })), "EMPLOYEE");
    expect(
      await screen.findByText(
        "An admin must retry or dismiss this propagation.",
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Retry propagation" }),
    ).toBeNull();
  });

  it("P-FE-6d FAILED, EMPLOYEE: the rows show their type only, last_error is null for employees (PA-10.10)", async () => {
    const r = paperResponse({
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
            last_error: null,
            updated_at: "2097-03-10T00:00:00Z",
          },
        ],
      },
    });
    renderPage(contextShowing(r, currentResponse({ delivery: r })), "EMPLOYEE");
    expect(await screen.findByText("CLIENT_TRAYS_FORWARD")).toBeTruthy();
    expect(
      screen.getByText("An admin must retry or dismiss this propagation."),
    ).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
describe("P-FE-10 reason forms", () => {
  it("P-FE-10 reopen: a failed request keeps the form and the typed reason; a successful one closes it", async () => {
    const r = paperResponse({ id: 7, status: "FINALIZED" });
    const ctx = contextShowing(r, currentResponse({ delivery: r }));
    (ctx.reopenPaper as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    renderPage(ctx, "ADMIN");

    fireEvent.click(
      await screen.findByRole("button", { name: "Reopen paper" }),
    );
    const box = (await screen.findByLabelText(
      "Reason for reopening (required)",
    )) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "  wrong qty  " } });

    fireEvent.click(screen.getByRole("button", { name: "Confirm reopen" }));
    await waitFor(() =>
      expect(ctx.reopenPaper).toHaveBeenCalledWith("wrong qty"),
    );
    expect(
      (
        screen.getByLabelText(
          "Reason for reopening (required)",
        ) as HTMLTextAreaElement
      ).value,
    ).toBe("  wrong qty  ");

    fireEvent.click(screen.getByRole("button", { name: "Confirm reopen" }));
    await waitFor(() =>
      expect(
        screen.queryByLabelText("Reason for reopening (required)"),
      ).toBeNull(),
    );
    expect(ctx.reopenPaper).toHaveBeenCalledTimes(2);
  });

  it("P-FE-10 revert: offered to an ADMIN on a MORNING_SUBMITTED paper only; an empty reason cannot be confirmed", async () => {
    const r = paperResponse({ id: 7, status: "MORNING_SUBMITTED" });
    const ctx = contextShowing(r, currentResponse({ delivery: r }));
    const { unmount } = renderPage(ctx, "ADMIN");
    fireEvent.click(
      await screen.findByRole("button", { name: "Revert morning submit" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Confirm revert" }),
    );
    expect(ctx.revertMorning).not.toHaveBeenCalled();
    unmount();

    renderPage(ctx, "EMPLOYEE");
    await screen.findByText("An admin must finalize this paper.");
    expect(
      screen.queryByRole("button", { name: "Revert morning submit" }),
    ).toBeNull();
  });
});

// ---------------------------------------------------------------------------
describe("P-FE-12 readiness before an irreversible action", () => {
  const draft = () => paperResponse({ id: 7, status: "DRAFT" });

  it("P-FE-12a readiness is asked only on request; problems and warnings are shown as lists", async () => {
    api.getReadiness.mockResolvedValue({
      paperId: 7,
      status: "DRAFT",
      action: "SUBMIT_NIGHT",
      ready: false,
      problems: ['Sheet "A": No orders', "Vehicle: required 10, allocated 0"],
      problemItems: [],
      warnings: ["Purchase: no vehicle allocation exists yet."],
      requiredActions: [],
    });
    renderPage(
      contextShowing(draft(), currentResponse({ delivery: draft() })),
      "EMPLOYEE",
    );
    const button = await screen.findByRole("button", {
      name: "Check readiness",
    });
    expect(api.getReadiness).not.toHaveBeenCalled();

    fireEvent.click(button);
    expect(
      await screen.findByText("Not ready to submit the night session."),
    ).toBeTruthy();
    expect(api.getReadiness).toHaveBeenCalledWith(7);
    expect(screen.getByText('Sheet "A": No orders')).toBeTruthy();
    expect(screen.getByText("Vehicle: required 10, allocated 0")).toBeTruthy();
    expect(screen.getByText("Warnings (they do not block)")).toBeTruthy();
    expect(
      screen.getByText("Purchase: no vehicle allocation exists yet."),
    ).toBeTruthy();
  });

  it("P-FE-12b ready: 'Ready to ...' and no problem list", async () => {
    api.getReadiness.mockResolvedValue({
      paperId: 7,
      status: "DRAFT",
      action: "SUBMIT_NIGHT",
      ready: true,
      problems: [],
      problemItems: [],
      warnings: [],
      requiredActions: [],
    });
    renderPage(
      contextShowing(draft(), currentResponse({ delivery: draft() })),
      "EMPLOYEE",
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Check readiness" }),
    );
    expect(
      await screen.findByText("Ready to submit the night session."),
    ).toBeTruthy();
    expect(screen.queryByText("Warnings (they do not block)")).toBeNull();
  });

  it("P-FE-12c action null: 'There is no further action for this paper.'", async () => {
    api.getReadiness.mockResolvedValue({
      paperId: 7,
      status: "MORNING_SUBMITTED",
      action: null,
      ready: false,
      problems: [],
      problemItems: [],
      warnings: [],
      requiredActions: [],
    });
    const m = paperResponse({ id: 7, status: "MORNING_SUBMITTED" });
    renderPage(contextShowing(m, currentResponse({ delivery: m })), "ADMIN");
    fireEvent.click(
      await screen.findByRole("button", { name: "Check readiness" }),
    );
    expect(
      await screen.findByText("There is no further action for this paper."),
    ).toBeTruthy();
  });

  it("P-FE-12d a readiness error shows every problem line", async () => {
    const { paperApiError } = await import("./paper-ui.harness");
    api.getReadiness.mockRejectedValue(
      paperApiError(404, "Order paper not found"),
    );
    renderPage(
      contextShowing(draft(), currentResponse({ delivery: draft() })),
      "EMPLOYEE",
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Check readiness" }),
    );
    expect(await screen.findByText("Order paper not found")).toBeTruthy();
  });

  it.todo(
    "P-FE-12e requiredActions [SIGN_OFF_ZERO_ALLOCATION] drives the Purchase sign-off button, never message text (Purchase page not provided; ReadinessResult ignores requiredActions)",
  );
  it.todo(
    "P-FE-7 display: a 400 with details[] is shown as a list on the page (the page that renders context.error, PaperLayout, was not provided)",
  );
});

// ---------------------------------------------------------------------------
describe("P-FE-13 routes card", () => {
  it("P-FE-13a each switch toggles only its own sheet", () => {
    const ctx = makeContext();
    h.ctx = ctx;
    withQuery(
      <RoutesCard
        sheets={[sheet(1, "Route A"), sheet(2, "Route B", true)]}
        canMarkNoOperation
      />,
    );
    const switches = screen.getAllByRole("switch");
    expect(switches).toHaveLength(2);
    fireEvent.click(switches[0]);
    expect(ctx.setSheetsNoOperation).toHaveBeenLastCalledWith([1], true);
    fireEvent.click(switches[1]);
    expect(ctx.setSheetsNoOperation).toHaveBeenLastCalledWith([2], false);
  });

  it("P-FE-13b while saving the switches are disabled (isUpdatingSheets) without the page-wide loading state", () => {
    h.ctx = makeContext({ isUpdatingSheets: true, isLoading: false });
    withQuery(<RoutesCard sheets={[sheet(1), sheet(2)]} canMarkNoOperation />);
    for (const s of screen.getAllByRole("switch"))
      expect(isDisabled(s)).toBe(true);
  });

  it("P-FE-13c outside DRAFT there are no switches; a marked route shows a 'No operation' badge", () => {
    h.ctx = makeContext();
    withQuery(
      <RoutesCard
        sheets={[sheet(1, "Route A"), sheet(2, "Route B", true)]}
        canMarkNoOperation={false}
      />,
    );
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
    expect(screen.getAllByText("No operation")).toHaveLength(1);
  });

  // ---------------------------------------------------------------------------
  describe("P-FE-15 blockedBy on screen (PA-5.10)", () => {
    const BLOCK =
      "Cannot finalize: the previous paper (2097-03-09) is DRAFT. Finalize it first.";

    it("P-FE-15a shown when finalize is the next action, to an ADMIN and to an EMPLOYEE; the button stays enabled (the server rechecks)", async () => {
      for (const role of ["ADMIN", "EMPLOYEE"] as const) {
        const r = paperResponse({
          id: 7,
          status: "MORNING_SUBMITTED",
          blockedBy: BLOCK,
        });
        const { unmount } = renderPage(
          contextShowing(r, currentResponse({ delivery: r })),
          role,
        );
        expect(await screen.findByText("Cannot be finalized yet")).toBeTruthy();
        expect(screen.getByText(BLOCK)).toBeTruthy();
        if (role === "ADMIN") {
          expect(
            isDisabled(screen.getByRole("button", { name: "Finalize paper" })),
          ).toBe(false);
        }
        unmount();
      }
    });

    it("P-FE-15b not shown when there is no blocker, or when finalize is not the next action", async () => {
      const free = paperResponse({
        id: 7,
        status: "MORNING_SUBMITTED",
        blockedBy: null,
      });
      const { unmount } = renderPage(
        contextShowing(free, currentResponse({ delivery: free })),
        "ADMIN",
      );
      await screen.findByText("Ready for finalization");
      expect(screen.queryByText("Cannot be finalized yet")).toBeNull();
      unmount();

      const night = paperResponse({
        id: 7,
        status: "NIGHT_SUBMITTED",
        blockedBy: BLOCK,
      });
      renderPage(
        contextShowing(night, currentResponse({ delivery: night })),
        "ADMIN",
      );
      await screen.findByText("Morning operations");
      expect(screen.queryByText("Cannot be finalized yet")).toBeNull();
    });
  });

  // ---------------------------------------------------------------------------
  describe("P-FE-17 void form (PA-21)", () => {
    const LABEL =
      "Reason for voiding this paper (required). Only an empty draft can be voided.";

    it("P-FE-17a an ADMIN on a DRAFT: an empty reason cannot be confirmed, the reason is sent trimmed, a failure keeps the form, a success closes it", async () => {
      const r = paperResponse({ id: 7, status: "DRAFT" });
      const ctx = contextShowing(r, currentResponse({ delivery: r }));
      (ctx.voidPaper as ReturnType<typeof vi.fn>)
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true);
      renderPage(ctx, "ADMIN");

      fireEvent.click(
        await screen.findByRole("button", { name: "Void paper" }),
      );
      fireEvent.click(
        await screen.findByRole("button", { name: "Confirm void" }),
      );
      expect(ctx.voidPaper).not.toHaveBeenCalled();

      fireEvent.change(screen.getByLabelText(LABEL), {
        target: { value: "  created twice  " },
      });
      fireEvent.click(screen.getByRole("button", { name: "Confirm void" }));
      await waitFor(() =>
        expect(ctx.voidPaper).toHaveBeenCalledWith("created twice"),
      );
      expect((screen.getByLabelText(LABEL) as HTMLTextAreaElement).value).toBe(
        "  created twice  ",
      );

      fireEvent.click(screen.getByRole("button", { name: "Confirm void" }));
      await waitFor(() => expect(screen.queryByLabelText(LABEL)).toBeNull());
      expect(ctx.voidPaper).toHaveBeenCalledTimes(2);
    });

    it("P-FE-17b not offered to an EMPLOYEE, nor on any status but DRAFT", async () => {
      const draft = paperResponse({ id: 7, status: "DRAFT" });
      const { unmount } = renderPage(
        contextShowing(draft, currentResponse({ delivery: draft })),
        "EMPLOYEE",
      );
      await screen.findByText("Night operations");
      expect(screen.queryByRole("button", { name: "Void paper" })).toBeNull();
      unmount();

      const titles = {
        NIGHT_SUBMITTED: "Morning operations",
        MORNING_SUBMITTED: "Ready for finalization",
        FINALIZED: "Paper finalized",
        REOPENED: "Paper reopened",
      } as const;

      for (const [status, title] of Object.entries(titles) as [
        keyof typeof titles,
        string,
      ][]) {
        const r = paperResponse({ id: 7, status });
        const view = renderPage(
          contextShowing(r, currentResponse({ delivery: r })),
          "ADMIN",
        );
        await screen.findByText(title);
        expect(screen.queryByRole("button", { name: "Void paper" })).toBeNull();
        view.unmount();
      }
    });
  });

  // ---------------------------------------------------------------------------
  describe("P-FE-16 add missing routes (PA-4.11)", () => {
    it("P-FE-16a offered while routes can be marked; says how many were added; nothing is shown after a failure", async () => {
      const ctx = makeContext({
        syncSheets: vi
          .fn()
          .mockResolvedValueOnce(2)
          .mockResolvedValueOnce(0)
          .mockResolvedValueOnce(null),
      });
      h.ctx = ctx;
      withQuery(<RoutesCard sheets={[sheet(1)]} canMarkNoOperation />);

      const button = screen.getByRole("button", { name: "Add missing routes" });

      fireEvent.click(button);
      expect(await screen.findByText("Added 2 routes.")).toBeTruthy();

      fireEvent.click(button);
      expect(
        await screen.findByText("Every active route already has a sheet."),
      ).toBeTruthy();

      fireEvent.click(button);
      await waitFor(() =>
        expect(
          screen.queryByText("Every active route already has a sheet."),
        ).toBeNull(),
      );
      expect(ctx.syncSheets).toHaveBeenCalledTimes(3);
    });

    it("P-FE-16b not offered outside DRAFT; disabled while routes are being saved", () => {
      h.ctx = makeContext();
      const { unmount } = withQuery(
        <RoutesCard sheets={[sheet(1)]} canMarkNoOperation={false} />,
      );
      expect(
        screen.queryByRole("button", { name: "Add missing routes" }),
      ).toBeNull();
      unmount();

      h.ctx = makeContext({ isUpdatingSheets: true });
      withQuery(<RoutesCard sheets={[sheet(1)]} canMarkNoOperation />);
      expect(
        isDisabled(screen.getByRole("button", { name: "Add missing routes" })),
      ).toBe(true);
    });
  });
});
