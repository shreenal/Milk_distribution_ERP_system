/**
 * Shared helpers for the Cash Settlement UI scenario spec (same approach as the Orders / Collections UI harnesses).
 * No AG Grid here: the page is made of plain inputs, so nothing needs a stub.
 */
import { AxiosError } from "axios";

export const T0 = "2026-10-29T04:00:00.000Z";
export const T1 = "2026-10-29T04:05:00.000Z";
export const T2 = "2026-10-29T04:10:00.000Z";

export const ZERO = {
  note2000: 0,
  note500: 0,
  note200: 0,
  note100: 0,
  note50: 0,
  note20: 0,
  note10: 0,
  coins: 0,
};

export type RouteSpec = { sheetId: number; name?: string };
export type ExpenseSpec = {
  id: number;
  sheetId: number;
  expenseTypeId?: number;
  amount: number;
};

export function cashView(
  o: {
    status?: string;
    token?: string;
    routes?: RouteSpec[];
    expenses?: ExpenseSpec[];
    permissions?: Partial<
      Record<
        | "canEditRouteExpenses"
        | "canEditRouteDenominations"
        | "canEditDirectCollections"
        | "canEditBankDeposits",
        boolean
      >
    >;
    ready?: boolean;
    routeMismatches?: string[];
    depositProblems?: string[];
  } = {},
) {
  const routes = o.routes ?? [
    { sheetId: 1, name: "Route A" },
    { sheetId: 2, name: "Route B" },
  ];
  const status = o.status ?? "NIGHT_SUBMITTED";
  const problems = [...(o.routeMismatches ?? []), ...(o.depositProblems ?? [])];
  return {
    paper: {
      id: 7,
      order_date: "2026-10-28",
      sale_date: "2026-10-29",
      status,
      night_entry_submitted_at: null,
      morning_entry_submitted_at: null,
      finalized_at: null,
      reopened_at: null,
      reopen_reason: null,
      created_at: T0,
      updated_at: o.token ?? T0,
    },
    workflow: {
      status,
      permissions: {
        canEditRouteExpenses: true,
        canEditRouteDenominations: true,
        canEditDirectCollections: true,
        canEditBankDeposits: true,
        ...(o.permissions ?? {}),
      },
    },
    cashSettlementUpdatedAt: o.token ?? T0,
    routeSettlements: routes.map((r) => ({
      sheetId: r.sheetId,
      routeName: r.name ?? `Route ${r.sheetId}`,
      routeCash: 0,
      expenseTotal: 0,
      routeNetCash: 0,
      denominationTotal: 0,
      difference: 0,
    })),
    routeExpenses: (o.expenses ?? []).map((e) => ({
      id: e.id,
      sheetId: e.sheetId,
      routeName:
        routes.find((r) => r.sheetId === e.sheetId)?.name ??
        `Route ${e.sheetId}`,
      expenseTypeId: e.expenseTypeId ?? 1,
      expenseTypeName: "Fuel",
      amount: e.amount,
    })),
    routeDenominations: [],
    directCollections: [],
    bankDeposits: [],
    summary: {
      totalRouteCash: 0,
      totalRouteExpenses: 0,
      totalRouteNetCash: 0,
      totalDeposits: 0,
      directCollectionCash: 0,
      officeCash: 0,
      cashInHandAfterDeposits: 0,
    },
    submission: {
      ready: o.ready ?? problems.length === 0,
      routeMismatches: o.routeMismatches ?? [],
      depositProblems: o.depositProblems ?? [],
    },
  };
}

/** What a successful save returns: the view without paper / workflow, plus success, changed and the new token. */
export function saveResponse(
  view: ReturnType<typeof cashView>,
  token: string | null,
  changed = true,
) {
  const { paper: _paper, workflow: _workflow, ...rest } = view;
  void _paper;
  void _workflow;
  return {
    ...rest,
    success: true as const,
    changed,
    cashSettlementUpdatedAt: token ?? view.cashSettlementUpdatedAt,
  };
}

/** An error shaped like what axios raises for the backend's error body (optionally with details[]). */
export function apiError(
  status: number,
  body: { message: string; details?: string[] },
) {
  return new AxiosError(body.message, "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    statusText: "",
    headers: {},
    config: {} as never,
    data: { statusCode: status, requestId: "req-test", ...body },
  });
}
