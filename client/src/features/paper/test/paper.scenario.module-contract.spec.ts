/**
 * Module API contracts with the backend (after the alignment pass).
 *
 * The module UI specs replace the api objects wholesale, so a wrong URL, method
 * or body would pass them. Here only the HTTP layer is replaced; every call is
 * checked against the backend controllers (global prefix `api`).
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

import { distributorTransferApi } from "../modules/paper-level/distributor-transfer/api/distributor-transfer.api";
import { ordersApi } from "../modules/sheet-level/orders/api/orders.api";

vi.mock("@/shared/api/http", () => ({
  http: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

const get = http.get as unknown as Mock;
const post = http.post as unknown as Mock;
const BODY = { sentinel: "response.data" };

beforeEach(() => {
  get.mockReset().mockResolvedValue({ data: BODY });
  post.mockReset().mockResolvedValue({ data: BODY });
});
afterEach(() => vi.clearAllMocks());

describe("distributor transfer", () => {
  it("generate sends the mandatory concurrency token", async () => {
    const result = await distributorTransferApi.generate(7, {
      expectedUpdatedAt: "2026-12-09T05:00:00.000Z",
    });

    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/api/distributor-transfer/7/generate", {
      expectedUpdatedAt: "2026-12-09T05:00:00.000Z",
    });
    expect(result).toBe(BODY);
  });
});

describe("orders reprice", () => {
  it("posts the reason and the dry-run flag to the paper route", async () => {
    const result = await ordersApi.repricePaper(7, {
      reason: "late rate",
      dryRun: true,
    });

    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/api/orders/paper/7/reprice", {
      reason: "late rate",
      dryRun: true,
    });
    expect(result).toBe(BODY);
  });
});
