# Cash Settlement: RULES

Scope: `modules/transactions/cash-settlement/`, `CashSettlementCalculationService` (`common/calculators/cash-settlement.calculator.ts`), `types/cash-settlement.types.ts`. If code and this file disagree, this file wins. If it is silent, STOP and ask.
A behavior change needs a new or amended rule ID, approved by the business owner, before code changes. IDs are stable (code comments cite them; tests use `S-nn` titles).
Not repeated here: global rules in `/AGENTS.md` (G-1 token, lost-response 409, timeout 409, G-2 atomic saves, G-3 status gating, G-5 no-operation, G-7 audit, G-8 access and no per-paper scoping (CS-1.3), G-9 HTTP, saves answer 200 (CS-11.2)); the status matrix (`PAPER_STATUS_DESCRIPTOR`, modules `ROUTE_EXPENSES`, `ROUTE_DENOMINATIONS`, `DIRECT_COLLECTIONS`, `BANK_DEPOSITS`); messages and caps in `cash-settlement.constants.ts`; request shape, ranges, 2 decimals, blank = 0 in the four save DTOs; arithmetic in the calculator; response shape in the builder and response DTO; roles and throttles on the controller.

## Workflow and token

- CS-2.2 / 5.7 / 5.8 Check order that changes the outcome: DTO shape and duplicate checks (same route, employee, expense id, deposit id) run BEFORE the transaction and beat a missing paper and a stale token (S-42). Inside: paper (404) -> status (400) -> token (409) -> request checks (400) -> token advance -> write. So wrong status + stale token = 400; stale token + foreign sheet = 409 (S-43, S-45).
- CS-10.1 The token is `order_paper.updated_at`. A paper always has one, so explicit `null` is ALWAYS 409 (never a first-save path). Date-only value = 409, unparseable = 400.
- CS-10.3 One token for all four sections and for Paper status changes: a save in one section makes every other open section stale. Other writers: a Collections save that creates or changes a positive `cash_collection` (CD-7.2; Collections is never refused because of this token, so a race has two valid outcomes, S-121), and Distributor Transfer (PA-8.11). A no-op save and marking no-operation do not move it. The Collections coupling is a direct same-transaction write; it is NOT in the dependency register (DEP-011 is ON_READ only).
- CS-2.4 After REOPENED only expenses and denominations are open; direct collections and deposits stay frozen, with no adjustment workflow (S21). Why: reopen corrects delivery results only (OD-2.3).

## Calculations and visibility

- CS-3.1 Route cash = `cash_collection` only, MILK + NON_MILK together. Office, cheque, online and bank-deposit amounts are in no figure (CD-7.1, owner-confirmed).
- CS-3.5 / 3.6 The normal summary is used in every status except REOPENED, including a re-finalized FINALIZED paper (`reconciliationDifference` then disappears; `submission` still lists mismatches). REOPENED: `reconciliationDifference` = total net cash - total counted.
- CS-3.7 No opening balance and no carry-forward: each paper is self-contained.
- CS-4.2 / 4.2a A route of a deactivated group is hidden unless route cash, expense total or counted notes is non-zero. The filter runs once in `getCashSettlementPaper`, so screen, totals and both gates see the same routes. Saving to a hidden route is allowed and makes it visible. "Cancelled" and "suspended" routes do not exist (only `is_active`).
- CS-4.4 `submission` is computed live with the gate's own checks and never blocks anything.
- CS-4.6 `routeName` is the frozen `order_sheet.group_name` (HI-1), never the live group name.

## Saves

- CS-6.2 / 6.3 / 8.3 / 9.3 Nothing is deleted by omission in any section. Expense lines and deposits are patched by stable id; removal only through `deletedExpenseIds`, `deletedEmployeeIds`, `deletedDepositIds`. Why: all sections are open together. Do not copy Vehicle Allocation's full-snapshot save.
- CS-6.4 / 9.2 The active check on expense type and bank applies only to NEW lines and to lines whose type or bank changes. A saved line keeps saving, amount included, after its type or bank is deactivated (DQ1, historical-record rule). An expense cannot move to another route (delete and add). Several lines for one route and type are allowed (S14).
- CS-6.5 A route's settlement record is created only when the route gets a new expense line (the line needs a parent) or a non-zero denominations entry. Known remainder: deleting a route's last expense leaves its zero record, and the route stays in `routeDenominations`.
- CS-7.2 / 7.3 Denominations save by route: only routes in the payload are overwritten. An all-zero entry for a route with no record creates nothing. Zeroing stored non-zero counts IS a change and keeps the record. `[]` is a valid no-op.
- CS-7.4 / 9.6 Saving is permissive, submission is strict: a counted total that differs from net cash, and deposits above available cash, are saved (200) and only reported in `submission`. Why: all sections are open together, so a hard check would make entry order matter (VA-5.12).
- CS-8.4 / 8.5 Direct collections, one row per employee per paper. An all-zero entry is judged FIRST: no stored row = ignored before any employee rule (an unknown or inactive id is no error, DQ2); stored row = removed (a change). Otherwise the employee must exist; an inactive one cannot get a NEW row, but an employee with a row on this paper stays updatable.
- CS-9.5 All-zero deposits are stored as sent (unlike direct collections).

## Submission gates (called by Paper)

- CS-12.1 / 12.4 Morning submit runs CS-12.2 and 12.3 and reports every problem together. Re-finalize of a REOPENED paper is non-blocking: the same findings come back as `Cash settlement:` warnings (PA-8.3, PA-8.9).
- CS-12.2 Per route, net cash must equal counted notes within 0.005. A negative net never matches. A route with no cash, expenses or counts passes.
- CS-12.3 The bankable pool is route denominations + direct collections only. Check (a) total deposits vs office cash uses BOOK net cash; check (b) per denomination uses COUNTED notes, so they can disagree while a route mismatches (S-141). Both always run.
- CS-12.5 SUPERSEDED by PA-8.3: Paper no longer calls the reconcile-on-finalize gate (the method stays in the code, unused).

## Known limits (accepted, do not "fix")

- CS-16.1 OPEN: the caps (100,000 notes, 100,000 coins, 10,000,000 expense) are placeholders in `CASH_SETTLEMENT_LIMITS`; S-35 to S-37 assert them.
- Owner decided NOT to apply (Section 15 of the old decision file): S12 no save-time block on negative net cash (it blocks at submit, CS-12.2); S14 repeated expense types stay; S20 no 403/422 (all 400); S21 no adjustment after reopen (CS-2.4); S35 / S36 shared retry and timestamp-token mechanisms.
- The GET reads the paper with one `findUnique`, outside a snapshot; worst case is a safe 409. Save responses are built inside the save transaction.
- `id` and the `deleted...Ids` arrays have no `@Max(2147483647)` and duplicate delete ids give the class-validator text; no overflow is reachable (in-memory id checks run first).
- The coin deposit message says "count" although coins are an amount (S-134 asserts the text as written).
- Not tested: S-53 (save races a Paper submit) and submit/finalize moving the token (Paper tests, PA-8.11); S-113 to S-115 run only as fault seams, the real 10 s timeout is not exercised.
- OPEN, unverified: only `CashSettlementPage` observes query key `["cash-settlement","paper",id]` in the files checked; a second observer elsewhere in the client would refetch under edits (needs a client-wide search). The masters hooks and the Reports module were never checked for the cash tables.

## Frontend contract (verified against `CashSettlementPage.tsx`, `useCashSettlement.ts`, `useSaveCashSettlement.ts`; UI spec `cash-settlement.scenario.ui.spec.tsx`)

- CS-18.1 / 18.2 Every save sends `cashSettlementUpdatedAt` of the cached view. A success merges the response into the query cache, so token and screen update without a GET.
- CS-18.3 / 16.10 The `submission` panel is always shown, listing every problem while the user edits.
- CS-18.4 / 18.5 A saved line sends its `id`, a new line none; removals go to the delete list (expense id, EMPLOYEE id, deposit id, saved rows only). Re-adding an employee clears it from the delete list; a saved direct row's employee is locked. Denominations send every visible route row; every entry carries all eight fields.
- CS-5.4 The page refuses to send: an expense without a type or outside 0.01..10,000,000 (a new line starts at 0), a direct row without an employee, a deposit without a bank.
- CS-18.6 A 409 whose message lacks "took too long and nothing was saved" reloads and discards all edits. Every other failure (timeout 409, 400, network) keeps edits. The kinds are told apart by the message text (accepted fragility, as CT-9.7).
- CS-18.7 Sections are enabled only by `workflow.permissions`, never a status test.
- CS-18.8 A save resets only its own section. The page remembers the token of its last own save; data carrying it never resets drafts, data with any other token resets every section (so Refresh after someone else's change discards edits, S-164).
- CS-18.9 The query refetches neither on window focus nor on reconnect.

Retired and moved IDs: `docs/refactor/cash-settlement.CUTLOG.md`, `PARKED_RULES.md` (delete after sign-off).
