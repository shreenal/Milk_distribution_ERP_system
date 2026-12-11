// @vitest-environment jsdom
/**
 * Paper UI, revision 4: the history and admin screens that use the new endpoints.
 * Scenarios: R4-U1 stuck papers (PA-5.11, PA-5.10); R4-U2 propagation problems: per-row actions, paging, export
 * (PA-10.11 to PA-10.13); R4-U3 audit panel: all papers, one paper, date range, export (PA-20.6, PA-20.8, PA-20.9)
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuditPanel } from "@/features/admin/audit/pages/AuditPage";
import PaperControlPage from "@/features/admin/papers/pages/PaperControlPage";

import { paperApi } from "../api/paper.api";
import StuckPapersCard from "../components/StuckPapersCard";
import { PROBLEMS_PAGE_SIZE } from "../queries/usePropagationProblems";
import type { PaperAuditEntry } from "../types/paper.types";
import { downloadBlob } from "../utils/download";
import { STUCK_AFTER_DAYS } from "../utils/paperRules";
import {
  emptyPropagation,
  makeContext,
  paperResponse,
  problemRow,
  stuckItem,
} from "./paper-ui.harness";

const h = vi.hoisted(() => ({ ctx: null as unknown }));

vi.mock("../context/PaperContext", () => ({ usePaperContext: () => h.ctx }));
vi.mock("../api/paper.api", () => ({
  paperApi: {
    getStuck: vi.fn(),
    getPropagationProblems: vi.fn(),
    retryPropagationRow: vi.fn(),
    dismissPropagationRow: vi.fn(),
    retryPropagation: vi.fn(),
    dismissPropagation: vi.fn(),
    exportPropagationProblemsCsv: vi.fn(),
    getVoided: vi.fn(),
    getByDate: vi.fn(),
    getAudit: vi.fn(),
    getAuditAll: vi.fn(),
    exportAuditCsv: vi.fn(),
  },
}));
vi.mock("@/shared/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("../utils/download", () => ({ downloadBlob: vi.fn() }));
vi.mock("@/features/masters/shared/components/MasterDatePicker", async () => ({
  MasterDatePicker: (await import("./paper-ui.harness")).MasterDatePickerStub,
}));

const api = vi.mocked(paperApi);

function withQuery(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  api.getPropagationProblems.mockResolvedValue([]);
  api.getVoided.mockResolvedValue([]);
});
afterEach(() => cleanup());

// ---------------------------------------------------------------------------
describe("R4-U1 stuck papers", () => {
  it("R4-U1a asks for papers older than STUCK_AFTER_DAYS and lists them with their blocker; Open passes the sale date on", async () => {
    api.getStuck.mockResolvedValue([
      stuckItem({
        id: 5,
        status: "REOPENED",
        saleDate: "2097-03-05",
        daysOverdue: 6,
        blockedBy:
          "Cannot finalize: the previous paper (2097-03-04) is DRAFT. Finalize it first.",
      }),
    ]);
    const onOpen = vi.fn();
    withQuery(<StuckPapersCard onOpen={onOpen} />);

    expect(await screen.findByText("Needs attention")).toBeTruthy();
    expect(api.getStuck).toHaveBeenCalledWith(STUCK_AFTER_DAYS);
    expect(screen.getByText("6 days since sale date")).toBeTruthy();
    expect(screen.getByText(/previous paper \(2097-03-04\)/)).toBeTruthy();
    expect(screen.getByText("Reopened")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(onOpen).toHaveBeenCalledWith("2097-03-05T00:00:00.000Z");
  });

  it.each([
    ["nothing is stuck", () => api.getStuck.mockResolvedValue([])],
    ["the request fails", () => api.getStuck.mockRejectedValue(new Error("x"))],
  ])("R4-U1b renders nothing when %s", async (_name, arrange) => {
    arrange();
    const { container } = withQuery(<StuckPapersCard onOpen={vi.fn()} />);
    await waitFor(() => expect(api.getStuck).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
});

// ---------------------------------------------------------------------------
describe("R4-U2 propagation problems", () => {
  const ROWS = () => [
    problemRow({ id: 1, paper_id: 7 }),
    problemRow({ id: 2, paper_id: 7, type: "DAIRY_TRAYS_FORWARD" }),
    problemRow({
      id: 3,
      paper_id: 8,
      status: "PENDING",
      last_error: null,
      paper: {
        id: 8,
        sale_date: "2097-03-11T00:00:00.000Z",
        status: "NIGHT_SUBMITTED",
      },
    }),
  ];

  function renderControl() {
    const ctx = makeContext({ selectedPaperId: 7 });
    h.ctx = ctx;
    api.getPropagationProblems.mockResolvedValue(ROWS());
    withQuery(<PaperControlPage />);
    return ctx;
  }

  it("R4-U2a every row has Retry and Dismiss; 'all' is offered only for a paper with two or more failed rows", async () => {
    renderControl();
    expect(
      await screen.findAllByRole("button", { name: "Retry" }),
    ).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: "Dismiss" })).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: "Retry all" })).toHaveLength(
      1,
    );
    expect(screen.getAllByRole("button", { name: "Dismiss all" })).toHaveLength(
      1,
    );
  });

  it("R4-U2b Retry acts on that one row; the selected paper is refreshed only when it is the row's paper", async () => {
    const ctx = renderControl();
    api.retryPropagationRow.mockResolvedValue({
      requeued: 1,
      propagation: emptyPropagation,
    });

    const retries = await screen.findAllByRole("button", { name: "Retry" });

    fireEvent.click(retries[2]); // row 3, paper 8: not the selected paper
    await waitFor(() =>
      expect(api.retryPropagationRow).toHaveBeenCalledWith(3),
    );
    expect(ctx.refreshPaper).not.toHaveBeenCalled();

    fireEvent.click(retries[0]); // row 1, paper 7: the selected paper
    await waitFor(() =>
      expect(api.retryPropagationRow).toHaveBeenCalledWith(1),
    );
    await waitFor(() => expect(ctx.refreshPaper).toHaveBeenCalledTimes(1));
  });

  it("R4-U2c Dismiss on a row needs a reason and sends it trimmed with the row id", async () => {
    renderControl();
    api.dismissPropagationRow.mockResolvedValue({
      dismissed: 1,
      propagation: emptyPropagation,
    });

    fireEvent.click(
      (await screen.findAllByRole("button", { name: "Dismiss" }))[0],
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Confirm dismiss" }),
    );
    expect(api.dismissPropagationRow).not.toHaveBeenCalled();

    fireEvent.change(
      screen.getByLabelText(
        "Reason for dismissing row #1 of paper #7 (required)",
      ),
      {
        target: { value: "  accepted  " },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirm dismiss" }));
    await waitFor(() =>
      expect(api.dismissPropagationRow).toHaveBeenCalledWith(1, "accepted"),
    );
  });

  it("R4-U2d 'Retry all' and 'Dismiss all' act on the whole paper (PA-10.4, PA-10.6)", async () => {
    renderControl();
    api.retryPropagation.mockResolvedValue({
      requeued: 2,
      propagation: emptyPropagation,
    });
    api.dismissPropagation.mockResolvedValue({
      dismissed: 2,
      propagation: emptyPropagation,
    });

    fireEvent.click(await screen.findByRole("button", { name: "Retry all" }));
    await waitFor(() => expect(api.retryPropagation).toHaveBeenCalledWith(7));

    fireEvent.click(screen.getByRole("button", { name: "Dismiss all" }));
    fireEvent.change(
      await screen.findByLabelText(
        "Reason for dismissing the failed updates of paper #7 (required)",
      ),
      { target: { value: "accepted" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirm dismiss" }));
    await waitFor(() =>
      expect(api.dismissPropagation).toHaveBeenCalledWith(7, "accepted"),
    );
  });

  it("R4-U2e a full page offers 'Load more', which asks for the rows after the last id (PA-10.12)", async () => {
    h.ctx = makeContext({ selectedPaperId: 7 });
    const page1 = Array.from({ length: PROBLEMS_PAGE_SIZE }, (_, i) =>
      problemRow({ id: i + 1, paper_id: 100 + i }),
    );
    api.getPropagationProblems
      .mockResolvedValueOnce(page1)
      .mockResolvedValueOnce([
        problemRow({ id: PROBLEMS_PAGE_SIZE + 1, paper_id: 500 }),
      ]);
    withQuery(<PaperControlPage />);

    expect(api.getPropagationProblems).toHaveBeenCalledTimes(1);
    expect(api.getPropagationProblems).toHaveBeenCalledWith(
      expect.objectContaining({ limit: PROBLEMS_PAGE_SIZE }),
    );

    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    await waitFor(() =>
      expect(api.getPropagationProblems).toHaveBeenLastCalledWith({
        limit: PROBLEMS_PAGE_SIZE,
        afterId: PROBLEMS_PAGE_SIZE,
      }),
    );
    // the second page was short: it was the last one
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Load more" })).toBeNull(),
    );
  });

  it("R4-U2f Export CSV downloads what the endpoint returns (PA-10.13)", async () => {
    renderControl();
    const blob = new Blob(["id\r\n"]);
    api.exportPropagationProblemsCsv.mockResolvedValue(blob);

    fireEvent.click(await screen.findByRole("button", { name: "Export CSV" }));
    await waitFor(() =>
      expect(downloadBlob).toHaveBeenCalledWith(
        blob,
        "propagation-problems.csv",
      ),
    );
  });
});

// ---------------------------------------------------------------------------
describe("R4-U3 audit panel", () => {
  const entry = (o: Partial<PaperAuditEntry> = {}): PaperAuditEntry => ({
    id: 1,
    order_paper_id: 7,
    action: "FINALIZED",
    from_status: "MORNING_SUBMITTED",
    to_status: "FINALIZED",
    user_id: 1,
    reason: null,
    details: null,
    created_at: "2097-03-10T10:00:00.000Z",
    user: { id: 1, username: "admin", first_name: "A", last_name: "B" },
    order_paper: { id: 7, sale_date: "2097-03-10T00:00:00.000Z" },
    ...o,
  });

  beforeEach(() => {
    api.getAuditAll.mockResolvedValue([
      entry({ id: 2 }),
      entry({
        id: 1,
        order_paper_id: 8,
        order_paper: { id: 8, sale_date: "2097-03-09T00:00:00.000Z" },
      }),
    ]);
  });

  it("R4-U3a with no sale date the log of every paper is shown, with a Paper column (PA-20.8)", async () => {
    withQuery(<AuditPanel />);

    expect(
      await screen.findByText(
        "Showing every paper. Pick a sale date to narrow it to one paper.",
      ),
    ).toBeTruthy();
    await waitFor(() =>
      expect(api.getAuditAll).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 50 }),
      ),
    );
    expect(api.getAudit).not.toHaveBeenCalled();
    expect(
      await screen.findByRole("columnheader", { name: "Paper" }),
    ).toBeTruthy();
  });

  it("R4-U3b picking a sale date narrows the log to that paper and drops the Paper column", async () => {
    api.getByDate.mockResolvedValue(paperResponse({ id: 7 }));
    api.getAudit.mockResolvedValue([entry()]);
    withQuery(<AuditPanel />);

    fireEvent.change(screen.getByLabelText("Pick the sale date of the paper"), {
      target: { value: "2097-03-10" },
    });

    await waitFor(() =>
      expect(api.getAudit).toHaveBeenCalledWith(
        7,
        expect.objectContaining({ limit: 50 }),
      ),
    );
    await screen.findByRole("columnheader", { name: "Status change" });
    expect(screen.queryByRole("columnheader", { name: "Paper" })).toBeNull();
  });

  it("R4-U3c the action date range is sent as dateFrom / dateTo; Clear empties it", async () => {
    withQuery(<AuditPanel />);
    await waitFor(() => expect(api.getAuditAll).toHaveBeenCalled());

    fireEvent.change(
      screen.getByLabelText("Pick the first day of the actions"),
      { target: { value: "2097-03-01" } },
    );
    await waitFor(() =>
      expect(api.getAuditAll).toHaveBeenCalledWith(
        expect.objectContaining({ dateFrom: "2097-03-01" }),
      ),
    );

    fireEvent.click(await screen.findByRole("button", { name: "Clear" }));
    expect(
      (
        screen.getByLabelText(
          "Pick the first day of the actions",
        ) as HTMLInputElement
      ).value,
    ).toBe("");
  });

  it("R4-U3d Export CSV asks for the current scope and filters and downloads the result (PA-20.9)", async () => {
    const blob = new Blob(["id\r\n"]);
    api.exportAuditCsv.mockResolvedValue(blob);
    withQuery(<AuditPanel />);

    fireEvent.click(await screen.findByRole("button", { name: "Export CSV" }));

    await waitFor(() =>
      expect(api.exportAuditCsv).toHaveBeenCalledWith(
        "all",
        expect.any(Object),
      ),
    );
    await waitFor(() =>
      expect(downloadBlob).toHaveBeenCalledWith(blob, "paper-audit.csv"),
    );
  });
});
