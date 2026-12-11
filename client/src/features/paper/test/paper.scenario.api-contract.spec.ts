/**
 * Paper UI: the contract of paper.api.ts with the backend (second-pass review, N-U4).
 * Scenarios: N-U4a .. N-U4e   (spec: PA-1.1, PA-4, PA-5, PA-8 to PA-11, PA-17.5, PA-18 to PA-21)
 * The UI specs replace `paperApi` wholesale, so a wrong URL, method or body in paper.api.ts would pass all of them. Here only the
 * HTTP layer (`http`) is replaced, and every call is checked for method, URL and body/params against the backend routes in
 * paper.controller.ts (global prefix `api`). Nothing is sent over the network.
 */
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from "vitest";

import { http } from "@/shared/api/http";

import { paperApi } from "../api/paper.api";

vi.mock("@/shared/api/http", () => ({
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

const get = http.get as unknown as Mock;
const post = http.post as unknown as Mock;
const put = http.put as unknown as Mock;
const BODY = { sentinel: "response.data" };

beforeEach(() => {
  get.mockReset().mockResolvedValue({ data: BODY });
  post.mockReset().mockResolvedValue({ data: BODY });
  put.mockReset().mockResolvedValue({ data: BODY });
});
afterEach(() => vi.clearAllMocks());

type Case = {
  name: string;
  call: () => Promise<unknown>;
  method: "get" | "post" | "put";
  url: string;
  // GET: the axios config (params, responseType); POST / PUT: the body. `undefined` = none is sent.
  second?: unknown;
};

const ID = 7;
const CASES: Case[] = [
  {
    name: "getAll()",
    call: () => paperApi.getAll(),
    method: "get",
    url: "/api/papers",
    second: { params: {} },
  },
  {
    name: "getAll(2, 10)",
    call: () => paperApi.getAll(2, 10),
    method: "get",
    url: "/api/papers",
    second: { params: { page: 2, pageSize: 10 } },
  },
  {
    name: "getList()",
    call: () => paperApi.getList(),
    method: "get",
    url: "/api/papers",
    second: { params: { include: "summary" } },
  },
  {
    name: "getList(filters)",
    call: () =>
      paperApi.getList({
        page: 2,
        pageSize: 20,
        status: "FINALIZED",
        dateFrom: "2097-03-01",
        dateTo: "2097-03-31",
        order: "asc",
      }),
    method: "get",
    url: "/api/papers",
    second: {
      params: {
        include: "summary",
        page: 2,
        pageSize: 20,
        status: "FINALIZED",
        dateFrom: "2097-03-01",
        dateTo: "2097-03-31",
        order: "asc",
      },
    },
  },
  {
    name: "getByDate",
    call: () => paperApi.getByDate("2097-03-10"),
    method: "get",
    url: "/api/papers/by-date/2097-03-10",
  },
  {
    name: "getCurrent",
    call: () => paperApi.getCurrent(),
    method: "get",
    url: "/api/papers/current",
  },
  {
    name: "getById",
    call: () => paperApi.getById(ID),
    method: "get",
    url: "/api/papers/7",
  },
  {
    name: "getReadiness",
    call: () => paperApi.getReadiness(ID),
    method: "get",
    url: "/api/papers/7/readiness",
  },
  {
    name: "getAudit",
    call: () => paperApi.getAudit(ID),
    method: "get",
    url: "/api/papers/7/audit",
  },
  {
    name: "getAudit(filters, paging)",
    call: () =>
      paperApi.getAudit(ID, {
        action: "FINALIZED",
        userId: 3,
        limit: 50,
        beforeId: 120,
        dateFrom: "2097-03-01",
        dateTo: "2097-03-31",
      }),
    method: "get",
    url: "/api/papers/7/audit",
    second: {
      params: {
        action: "FINALIZED",
        userId: 3,
        limit: 50,
        beforeId: 120,
        dateFrom: "2097-03-01",
        dateTo: "2097-03-31",
      },
    },
  },
  {
    name: "getProgress",
    call: () => paperApi.getProgress(ID),
    method: "get",
    url: "/api/papers/7/progress",
  },
  {
    name: "getPropagation",
    call: () => paperApi.getPropagation(ID),
    method: "get",
    url: "/api/papers/7/propagation",
  },
  {
    name: "getPropagationProblems",
    call: () => paperApi.getPropagationProblems(),
    method: "get",
    url: "/api/papers/propagation/problems",
  },
  {
    name: "getPropagationProblems(paging)",
    call: () => paperApi.getPropagationProblems({ limit: 50, afterId: 9 }),
    method: "get",
    url: "/api/papers/propagation/problems",
    second: { params: { limit: 50, afterId: 9 } },
  },
  {
    name: "submitNight",
    call: () => paperApi.submitNight(ID),
    method: "post",
    url: "/api/papers/7/submit-night",
  },
  {
    name: "submitMorning",
    call: () => paperApi.submitMorning(ID),
    method: "post",
    url: "/api/papers/7/submit-morning",
  },
  {
    name: "finalize",
    call: () => paperApi.finalize(ID),
    method: "post",
    url: "/api/papers/7/finalize",
  },
  {
    name: "finalize(expectedStatus)",
    call: () => paperApi.finalize(ID, "MORNING_SUBMITTED"),
    method: "post",
    url: "/api/papers/7/finalize",
    second: { expectedStatus: "MORNING_SUBMITTED" },
  },
  {
    name: "retryPropagation",
    call: () => paperApi.retryPropagation(ID),
    method: "post",
    url: "/api/papers/7/propagation/retry",
  },
  {
    name: "reopen",
    call: () => paperApi.reopen(ID, "  fix qty  "),
    method: "post",
    url: "/api/papers/7/reopen",
    second: { reason: "  fix qty  " },
  },
  {
    name: "reopen(expectedStatus)",
    call: () => paperApi.reopen(ID, "fix", "FINALIZED"),
    method: "post",
    url: "/api/papers/7/reopen",
    second: { reason: "fix", expectedStatus: "FINALIZED" },
  },
  {
    name: "revertMorning",
    call: () => paperApi.revertMorning(ID, "wrong"),
    method: "post",
    url: "/api/papers/7/revert-morning",
    second: { reason: "wrong" },
  },
  {
    name: "dismissPropagation",
    call: () => paperApi.dismissPropagation(ID, "accepted"),
    method: "post",
    url: "/api/papers/7/propagation/dismiss",
    second: { reason: "accepted" },
  },
  {
    name: "setSheetsNoOperation",
    call: () =>
      paperApi.setSheetsNoOperation(ID, {
        sheetIds: [1, 2],
        noOperation: true,
      }),
    method: "put",
    url: "/api/papers/7/sheets/no-operation",
    second: { sheetIds: [1, 2], noOperation: true },
  },
  {
    name: "generate()",
    call: () => paperApi.generate(),
    method: "post",
    url: "/api/papers",
    second: {},
  },
  {
    name: "generate(backfill)",
    call: () => paperApi.generate({ date: "2097-03-05", reason: "missed" }),
    method: "post",
    url: "/api/papers",
    second: { date: "2097-03-05", reason: "missed" },
  },
  // Revision 4
  {
    name: "syncSheets",
    call: () => paperApi.syncSheets(ID),
    method: "post",
    url: "/api/papers/7/sheets/sync",
  },
  {
    name: "getStuck(1)",
    call: () => paperApi.getStuck(1),
    method: "get",
    url: "/api/papers/stuck",
    second: { params: { days: 1 } },
  },
  {
    name: "voidPaper",
    call: () => paperApi.voidPaper(ID, "mistake"),
    method: "post",
    url: "/api/papers/7/void",
    second: { reason: "mistake" },
  },
  {
    name: "getVoided",
    call: () => paperApi.getVoided(),
    method: "get",
    url: "/api/papers/voided",
  },
  {
    name: "getAuditAll",
    call: () => paperApi.getAuditAll({ action: "REOPENED", paperId: 3 }),
    method: "get",
    url: "/api/papers/audit",
    second: { params: { action: "REOPENED", paperId: 3 } },
  },
  {
    name: "retryPropagationRow",
    call: () => paperApi.retryPropagationRow(11),
    method: "post",
    url: "/api/papers/propagation/11/retry",
  },
  {
    name: "dismissPropagationRow",
    call: () => paperApi.dismissPropagationRow(11, "accepted"),
    method: "post",
    url: "/api/papers/propagation/11/dismiss",
    second: { reason: "accepted" },
  },
  {
    name: "exportAuditCsv(all)",
    call: () => paperApi.exportAuditCsv("all", { action: "FINALIZED" }),
    method: "get",
    url: "/api/papers/audit/export",
    second: { params: { action: "FINALIZED" }, responseType: "blob" },
  },
  {
    name: "exportAuditCsv(paper)",
    call: () => paperApi.exportAuditCsv(ID),
    method: "get",
    url: "/api/papers/7/audit/export",
    second: { responseType: "blob" },
  },
  {
    name: "exportPropagationProblemsCsv",
    call: () => paperApi.exportPropagationProblemsCsv({ limit: 50 }),
    method: "get",
    url: "/api/papers/propagation/problems/export",
    second: { params: { limit: 50 }, responseType: "blob" },
  },
];

describe("N-U4 every paperApi call hits the specified backend route", () => {
  it.each(CASES)(
    "N-U4a $name: $method $url, exactly one request, returns response.data",
    async (c) => {
      const result = await c.call();

      const mocks = { get, post, put };
      const used = mocks[c.method];
      expect(used).toHaveBeenCalledTimes(1);
      for (const [name, mock] of Object.entries(mocks)) {
        if (name !== c.method) expect(mock).not.toHaveBeenCalled();
      }

      const [url, second, ...rest] = used.mock.calls[0];
      expect(url).toBe(c.url);
      expect(second).toEqual(c.second);
      expect(rest).toEqual([]);
      expect(result).toBe(BODY);
    },
  );
});

describe("N-U4b the endpoints with no body send none (PA-11.6; finalize sends one only with an expectedStatus, PA-11.8)", () => {
  it.each([
    "submitNight",
    "submitMorning",
    "finalize",
    "retryPropagation",
    "syncSheets",
  ] as const)("N-U4b %s posts without a body", async (name) => {
    await paperApi[name](ID);
    expect(post.mock.calls[0][1]).toBeUndefined();
  });
});

describe("N-U4c the reason is sent exactly as given; trimming and the 1000-character limit are the form's and the backend's job", () => {
  it("N-U4c reopen / revert / dismiss do not alter the reason", async () => {
    const reason = "  keep  my   spaces  ";
    await paperApi.reopen(ID, reason);
    await paperApi.revertMorning(ID, reason);
    await paperApi.dismissPropagation(ID, reason);
    await paperApi.dismissPropagationRow(11, reason);
    await paperApi.voidPaper(ID, reason);
    expect(post.mock.calls.map((c) => c[1])).toEqual([
      { reason },
      { reason },
      { reason },
      { reason },
      { reason },
    ]);
  });
});

describe("N-U4d failures", () => {
  it("N-U4d an HTTP error is passed on unchanged (the context decides how to show it)", async () => {
    const error = Object.assign(new Error("Request failed"), {
      response: { status: 409 },
    });
    post.mockRejectedValue(error);
    await expect(paperApi.finalize(ID)).rejects.toBe(error);
  });

  it("N-U4d an export failure is passed on unchanged too (the Blob body is read by the caller)", async () => {
    const error = Object.assign(new Error("Request failed"), {
      response: { status: 403, data: new Blob(["{}"]) },
    });
    get.mockRejectedValue(error);
    await expect(paperApi.exportAuditCsv("all")).rejects.toBe(error);
  });
});

describe("N-U4e the list never sends a parameter the backend rejects (PA-5.2, PA-5.4)", () => {
  it("N-U4e getAll / getList send no `date`: the lookup has its own route", async () => {
    await paperApi.getAll(1, 50);
    await paperApi.getList({ status: "FINALIZED" });
    for (const [, config] of get.mock.calls) {
      expect(config.params).not.toHaveProperty("date");
    }
  });
});
