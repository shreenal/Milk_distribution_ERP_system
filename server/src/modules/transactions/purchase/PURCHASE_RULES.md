# Purchase: RULES

Scope: `modules/transactions/purchase/` (plus `PurchaseVarianceCalculator` and the Purchase part of `TrayCalculationService`). If code and this file disagree, this file wins. If it is silent, STOP and ask.
A behavior change needs a new or amended rule ID, approved by the business owner, before code changes. IDs are stable (code comments cite them; tests use `PU-nn` scenario ids).
Not repeated here: global rules in `/AGENTS.md` (G-1 token, lost-response 409 and timeout 409, G-2 atomic saves, G-3 status gating, G-4 money, G-5 no-operation, G-8 access, G-9 HTTP); billing formula in `line-billing.util.ts` (PG-1); editable statuses in `PAPER_STATUS_DESCRIPTOR` (`PURCHASES`); messages and limits in `purchase.constants.ts`; request shape in the DTOs; variance thresholds in `purchase-variance.constant.ts`; grid, columns and totals in `purchase.builder.ts`.

## Entry model

- PD-14 / PD-16 One entry per session + vehicle + distributor + category + product (`buildPurchaseKey`). The DB key (paper, session, vehicle, product_link) is stricter; add no wider index.
- PD-12 The first save inserts the header with a plain INSERT, never an upsert, so two first saves cannot both win (loser = 409). The header's `updated_at` is the only token, shared by every Purchase write.
- PD-79 Requirements come from the order line's STORED supplier, never from the live link. Entries keep their own distributor and frozen link. A wrong link is deactivated and replaced (OD-8.9); a deactivated link used by saved entries makes admin recalculation fail (PD-24).
- PD-20 / PD-21 / PD-22 / PD-30 / PD-81 / PD-83 Frozen at an entry's first save: link, rate, GST %, `pricing_quantity`, `units_per_order_unit`, `pricing_unit`, gatepass date, product label (insert only, OD-10.4). An ordinary save changes only quantity, the three amounts and the allocation snapshot. Money uses `pricing_quantity`; `units_per_order_unit` is physical only. Saved cell = FROZEN, pre-filled default = LIVE. The DB trigger (HI-7c) freezes link, pricing fields, label and GST %; rate, gatepass date, the three amounts and `tray_type_id` stay updatable for recalculation and tray re-evaluation (PD-23, PD-34).
- PD-33 The tray type is frozen too, an empty one included (null = no rule matched then, OD-10.5). Dairy trays read only the stored value.

## Input and zero handling

- PD-39 Explicit 0 = confirmed zero (stored, satisfies the gate). `null` / `""` on a cell with a saved entry = 0 (B8). On a never-saved cell it, like an omitted field, means "no entry": no operation, and the cell still counts as missing at submit.
- PD-1 / PD-3 / PD-48 New entry with a POSITIVE quantity and no active link = 400. A new ZERO is never an error: left out and returned in `ignoredEntries` as NOT_ALLOCATED_AND_NOT_SAVED (never allocated and never saved, link or not) or MISSING_CONFIGURATION (allocated but no link, rate or order unit: the rate column is mandatory). New positive with no rate or no order unit = 400. Link checks apply to new rows only (saved rows keep the frozen link).
- PD-4 The allocation the screen saw (`sourceAllocationId`, `sourceAllocatedQty`) must be echoed for EVERY cell that has a current allocation, saved or not. Missing or different = 400. A saved entry whose allocation is gone = 400 (resolve by deletion). Why: Vehicle Allocation never moves the purchase token (VA-9.6), so the echo is the only detection of an allocation changed under an open screen.
- PD-63 A positive quantity may not exceed the current allocation. Exception: a saved entry already above its lowered allocation and sent back with its stored quantity is left as it is, returned as UNCHANGED_EXCEEDS_ALLOCATION, stays stale and keeps blocking submit. Raising or changing it = 400. So a save never produces SURPLUS.
- PD-27 More than 2 decimals on a new or changed quantity = 400, never rounded; an unchanged echo of a stored value is tolerated. Checked INSIDE the transaction after token and allocation checks (siblings check before), so a stale token wins over it.
- PD-74 Structure errors (purge conflicts, empty-entries guard, unknown delete ids) are thrown alone and first. Entry problems are collected together; pricing problems of new positive entries are collected together after those are clear.

## Deletion and purge

- PD-5 / PD-6 / PD-18 Purchase is a partial upsert: only submitted entries are touched and NOTHING is deleted by omission (Vehicle Allocation is a full snapshot; do not copy that). Delete = `deletedEntryIds` (every id must belong to this paper) or `purgeAll`.
- PD-9 `entries: []` over saved entries without delete, purge or tray re-evaluation = 400. A non-empty payload of only untracked cells is a no-op and bypasses this guard.
- PD-10 / PD-69 `purgeAll` = ADMIN only (the 403 wins over 404, 400 status and 409), needs `purgeScope: "PAPER"`, cannot be combined with entries, `deletedEntryIds` or `reevaluateTrays`, and deletes every entry, orphans included. PD-11 Saving and deleting the same entry in one request = 400.
- PD-73 Any employee may delete any saved entry of an editable paper: no confirmation, reason optional. PD-62 (RETIRED, superseded by PD-86; never reuse) Delete and purge write one `change_audit_log` row (`purchase_entry`, actor, reason, old values) in the same transaction. Ordinary quantity saves were deliberately NOT audited.
- PD-86 (C2, supersedes PD-62) Every real Purchase save writes one `change_audit_log` row in the same transaction via `recordChange`: ordinary insert/update save action `PURCHASE_SAVED`, entity `purchase_paper`, entityId = header id, paperId set, details = changed rows with before/after values; zero-allocation sign-off action `PURCHASE_ZERO_ALLOCATION_SIGNED_OFF`, same entity, only when `changed: true`. Existing `PURCHASE_DELETE_ENTRIES` and `PURCHASE_PURGE_ALL` actions stay as they are. A no-op writes nothing.

## Orphans, stale entries and the submit gate

- PD-7 / PD-68 Orphan = a saved entry with no grid cell OR no current allocation above 0. Never drawn, no variance, never also reported as stale. PD-8 It blocks morning submit until explicitly deleted.
- PD-37 / PD-65 Stale = the saved allocated QUANTITY differs from the current one. The allocation row id is NOT compared (Vehicle Allocation deletes and re-creates rows); an entry with no snapshot at all (legacy) is never stale. In NIGHT_SUBMITTED a MORNING purchase goes stale when the MORNING allocation changes and must be re-saved (designed); NIGHT cannot, its allocation is locked. When an allocation row is deleted the DB nulls the id snapshot (HI-2) and the quantity snapshot stays, which is why only quantity is judged.
- PD-36 / PD-42 / PD-54 The gate (morning submit and re-finalize of REOPENED; not night submit, not finalize of MORNING_SUBMITTED) checks completeness, never fulfilment: a saved decision for every allocation above 0 (a confirmed zero counts, a CRITICAL shortfall does not block), no orphan, no stale, sign-off where required. Everything is reported at once; Paper surfaces only `details[]` and `requiredActions`.
- PD-38 / PD-66 / PD-61 / PD-70 Zero-allocation sign-off: only while purchases are editable (never DRAFT); any allocation above 0 = 400 (checked BEFORE the token); not revocable; idempotent (repeat with the current token = `changed: false`); any employee. It is ignored while an allocation exists and counts again if all allocations disappear. `signOffRequired` is true only when a sign-off can be recorded now. `isZeroAllocationSignOffPending` is the one test shared by the gate and Paper readiness.
- PD-64 The dairy-tray header is ensured at paper generation and by EVERY successful sign-off, a repeat call included, in the same transaction.

## Pricing and rates

- PD-82 / PD-84 / PD-85 `purchase_rate` is the basic (GST-exclusive) rate; `purchase_amount` is the TOTAL including GST (G-4). An unsaved cell's estimate uses the product's CURRENT GST % because nothing is frozen yet. Screen flags: `taxExclusive: false`, `gstApplied: true`. DB backstops `chk_pe_gst` and `chk_pe_amounts` (HI-7e, PG-10). [UNVERIFIED: `chk_pe_gst` is not in the raw migration file provided, although HI-7e says it was added there.]
- PD-26 / PD-67 The rate is looked up on the gatepass day, an IST calendar day: valid when `effective_from` is before the next IST midnight and `effective_to` is empty or not before the IST day start; latest `effective_from` wins. Brand policy SAME_DAY = sale date, PREVIOUS_DAY = the day before; the session never matters. The date is frozen on the entry; a policy change later affects new entries and admin recalculation only.
- PD-23 / PD-24 / PD-25 Rate recalculation (ADMIN, REOPENED only, whole paper, orphans included, reason mandatory) refreshes rate, gatepass date and the three amounts, using each entry's own frozen GST %, `pricing_quantity` and order-unit snapshot (never rewritten or re-validated). All or nothing: a missing active link or rate fails the request and lists every problem. `dryRun` reports the same figures, writes nothing, moves no token. Nothing differing = `changed: false`, token untouched. A real run writes one `PURCHASE_RATES_RECALCULATED` paper audit row and never recalculates dairy trays. A rate row that would change a MORNING_SUBMITTED or FINALIZED paper is refused by the rates module (parked OD-10.8): reopen, fix the rate, recalculate.

## Trays, dairy side effects, variance

- PD-34 / PD-35 Only ADMIN `reevaluateTrays` (any editable status) re-resolves tray types from today's active rules. It may be combined with entries and writes a `PURCHASE_TRAYS_REEVALUATED` paper audit row when something changed. Rule matching: parked tray-rules (CT-14.5, DT-6.6).
- PD-19 / PD-28 Every save that changes entries recalculates this paper's dairy ledger in the same transaction (DT-10.1; rounding DT-6.4). A dairy return conflict = 409 and the Purchase write rolls back (DT-6.5). A no-op save recalculates nothing. Logs are written AFTER commit so a serialization retry never duplicates them.
- PD-41 A CRITICAL shortfall (more than 20% below allocation) never blocks. `shortfallWarnings` and its log line cover only entries this request stores or changes, never ignored or unchanged ones. PD-43 / PD-44 Variance always carries its direction; UNPLANNED_ALLOCATION exists in the calculator but is no longer produced on the grid.
- PD-45 / PD-46 Estimated (unsaved cells) and persisted (saved) totals are never combined. The response-level persisted total includes orphans; row and grid totals do not.

## Known limits (accepted, do not "fix")

- PD-75 OPEN: GET, saves and the gate load every order line and allocation of the paper, and updates run one row at a time inside the 10 s transaction. Measure on the largest real paper before go-live (PU-166 is a todo).
- PD-76 Removed in the dead-code cleanup: `findProductLinkRateForDate`, `findPurchaseRateForDistributorProduct`, `findVehicles`, `findDistributorProcurementRules`, `findLatestVehicleAllocationPaper`, `findVehicleAllocationPapersForOrderPaper`, `getProductLink`, `PurchaseCommercialContext` and the commented-out token helpers are gone. Do not reintroduce them: the two rate helpers used UTC-midnight rate semantics that contradict PD-26. Cells with no allocation and no entry carry rate and amount 0, not null.
- B6 (Register) masks rates and amounts for EMPLOYEE in the day report and statements only. The Purchase screen shows them to employees on purpose; do not mask them (G-8).
- Open items: O-3 `shortfallComment` is logged, never stored. O-11 per-line GST rounding (PG-1, PG-8) is not yet checked against a real dairy invoice (PG V-1, owner to supply a sample). O-12 GST is not effective-dated and HSN is not carried on purchases. PU-105 OPEN: an entry whose `category` does not match its allocation key (positive = 400, zero = ignored) needs an owner decision. PD-27's legacy-echo tolerance is unreachable (`Decimal(10,2)`), kept as a safeguard.
- Pending tests: PU-210 (a changed link does not move demand) is not written; PU-166 is a todo; `dryRun`, the `change_audit_log` / `paper_audit_log` rows and any purchase with GST above 0 have no Purchase scenario yet.

## Frontend contract (spec: `purchase.scenario.ui.spec.tsx`, written, NOT yet run) [UNVERIFIED: client source not provided]

- PD-53 Inputs follow `workflow.editable`, never a status test. The save sends every cell that has an allocation (not only edited ones) with the PD-4 echo; cells marked removed go to `deletedEntryIds`; cells with no allocation are skipped.
- PD-77 After a failed write: 409 "data changed" (stale token, first-save race, exhausted retries) = discard the draft and reload; 409 "took too long" and 409 with `details[]` (dairy return) = keep edits, no reload; 400 = keep edits and list details. A retry sends the same payload and token. The kinds are told apart by the response body (accepted fragility, as CT-9.7).
- PD-78 No refetch on focus or reconnect; the draft keeps the token captured when editing started. No other observer of the same query key while edits exist.

Retired and moved IDs: `docs/refactor/purchase.CUTLOG.md`, `PARKED_RULES.md` (delete after sign-off).
