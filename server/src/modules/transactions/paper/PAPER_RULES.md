# Paper: RULES

Scope: `modules/transactions/paper/`, the paper block of `WorkflowBuilder`, `PAPER_TRANSITIONS`, and propagation retry/dismiss in `propagation-outbox.repository.ts`. If code and this file disagree, this file wins. If it is silent, STOP and ask.
A behavior change needs a new or amended rule ID, approved by the owner, before code changes. IDs are stable (code comments and test titles cite them; tests use `P-xx`, `N-xx`, `R4-xx`).
Not repeated here: global rules in `/AGENTS.md` (G-1 token, G-2 atomic saves, retries, timeouts, G-3 status gating, G-5 no-operation, G-8 access, G-9 HTTP, G-10 dates); statuses, edges, flags and what each status unlocks in `PAPER_STATUS_DESCRIPTOR` / `PAPER_TRANSITIONS`; messages and limits in `paper.constants.ts`; request shape in the DTOs; roles and throttles on the controller; list, audit, stuck, progress and export queries and the one answer shape (`paperView`) in `paper.service.ts`; the per-module gates in `paper-validation.service.ts`.

## What the statuses mean

- PA-2.5 FINALIZED = financially closed, not "everything downstream is settled": later days' client-tray and dairy-tray balances refresh in the background and may be IN_PROGRESS or FAILED. Anything consuming a finalized paper reads propagation first.
- PA-2.6 / 8.10 `night_entry_submitted_at`, `morning_entry_submitted_at`, `finalized_at`, `reopened_at`, `reopen_reason` are latest-value fields: `finalized_at` is overwritten on every re-finalize; `reopened_at` and `reopen_reason` stay after it. History is the audit log (PA-20.1).
- PA-13.2 Workflow flags, `blockedBy` (PA-5.10) and readiness (PA-19) are advisory: status only, not readiness; every action rechecks inside its own transaction.
- PA-5.1 `GET /papers/current` returns two papers by name: `delivery` (sale date today IST, being completed) and `ordering` (sale date tomorrow, being ordered). `ordering: null` = generate it; `delivery: null` = missed, admin backfill. A screen open across IST midnight shows the old day until it reloads or acts (PA-14.16).
- PA-5.9 Progress only reports timestamps the owning modules wrote on the sheet row; it never decides "complete" (readiness does) and carries no money.

## Generate and backfill

- PA-4.1 `date` is the SALE date. Omitted = the ordering paper. Later than that: 400. Earlier = backfill (PA-4.8).
- PA-4.2 One transaction creates: the paper (DRAFT), one sheet per ACTIVE delivery group, the dairy-tray header (the Dairy Trays gate at morning submit fails without it, PD-64) and the audit entry. No active group: 400, nothing created.
- PA-4.3 Generating twice is safe: an existing paper is returned (`created: false`) whatever its status, age or the caller's role. Backfill rules run only when a paper would be CREATED. Nothing is audited unless sheets were added.
- PA-4.4 / 4.11 / 4.5 While DRAFT, generate again, or `POST .../sheets/sync` (DRAFT only, else 400), adds a sheet for every active group without one, audited once as `GENERATED` with `existingPaper: true`; adding nothing writes nothing. Existing sheets are never changed or removed. A deactivated group keeps its sheet and it is checked like any other (PA-6.5). Past DRAFT: returned unchanged.
- PA-4.6 Concurrent generate: the unique sale date fails the loser, which re-reads by sale date and returns the winner's paper. A unique violation that finds no paper is re-thrown, never treated as success.
- PA-4.8 Backfill: caller is ADMIN by the role loaded from the database on every request, never the token claim; non-empty trimmed `reason`, at most 1000 characters; within `DATE_CONFIG.MAX_BACKDATE_DAYS` of the ordering date; audit `GENERATED_BACKFILL`. Sheets use the groups active NOW; rates resolve as of the paper's own sale date (OD-9.1).
- PA-4.10 Accepted trade-offs of a backfilled paper: (a) tray openings are calculated live, so its own screens are right at once; (b) later papers' STORED openings are stale until it is finalized, then forward propagation refreshes them, FINALIZED ones too, without reopening; (c) Return and Purchase writes refuse (409) a change that strands a later return (DT-5.10, DT-10.2), but legacy data that still conflicts FAILS the propagation job and blocks the next finalize (PA-8.4) until retried or dismissed; (d) sequential finalization checks only the nearest earlier paper, so a backfilled paper may close after later ones: the one accepted exception to "days close in order".

## Night and morning gates

- PA-6.3 Night submit has NO client-tray ledger check: a sheet that orders only non-tray products, or under one crate in total, has no ledger line and must still submit. Supersedes CT-12.1.
- PA-6.4 / 7.4 / 8.6 Readiness checks are read-only, so every failure across all sheets and modules is reported together as 400 `{ message, details[] }`, duplicates once, nothing changed. A database or programming error is NOT collected: it fails at once. Each supplier+owner pair without a transfer rule is its own detail.
- PA-6.5 / 17.2 Orders check ("at least one line above 0") at NIGHT is skipped for a no-operation sheet, with or without lines, and for a deactivated group's sheet with no line. A deactivated group's sheet WITH lines is checked. An ACTIVE group's unmarked empty sheet blocks (OD-6.15). The Collections check always runs.
- PA-7.5 / 17.3 Orders checks at MORNING are skipped for every no-operation sheet, with or without lines (F-13, G-5: its lines are excluded and read-only), and for a deactivated group's sheet with no line. A deactivated group's sheet WITH lines is checked. Decided 2026-12-18: the code wins; the old "a marked sheet with lines is validated" is retired. Collections checks always run.
- PA-7.2 Order of detail messages (changes what the user sees first): per sheet in sheet order (Orders morning, quantity sanity, Collections), then Vehicle Allocation, Purchase, Dairy Trays, Distributor Transfer, Cash Settlement. Details are NOT grouped by gate.
- PA-17.4 The flag removes only the Orders "must have an order" requirement. Orders and Collections writes on a marked sheet are rejected (G-5, B10), which supersedes the old "blocks nothing".
- PA-17.5 / 17.6 Mark and unmark only while DRAFT. Marking is refused (409) while the sheet holds non-zero Orders or Collections data (G-5). Setting an existing value changes nothing, writes no audit and does not advance `order_paper.updated_at`.
- PA-7.4 / 19.5 A paper with no allocation above 0 and no zero-allocation sign-off cannot pass morning submit (PD-38, PD-54). Reported as data: the morning 400 and NIGHT_SUBMITTED readiness carry `requiredActions: ["SIGN_OFF_ZERO_ALLOCATION"]`; DRAFT readiness only warns, because the sign-off cannot be recorded in DRAFT (PD-66). Screens use the field, never the message text. A new value needs a new decision. A fully closed day: mark every sheet, night submit, sign-off, morning submit.

## Finalize

- PA-8.2 The nearest EARLIER paper must be FINALIZED (409), also when re-finalizing; gaps do not matter; the first paper passes. Why: tray balances and cash flow from day to day.
- PA-8.4 A FAILED outbox row on the previous paper blocks (409). PENDING, PROCESSING and DISMISSED do not (every save already recalculates synchronously; propagation is the safety net). It stops blocking after a successful retry, a dismiss or a newer DONE job (PA-10.7). Only the previous paper is checked. Order that changes the outcome: `expectedStatus` (PA-11.8), already FINALIZED 409, wrong stage 400, previous paper 409, readiness 400.
- PA-8.3 Re-finalizing a REOPENED paper re-runs the completion checks EXCEPT Vehicle Allocation (locked while REOPENED, VA-2.4; Purchase keeps its own stale/orphan gate) and Cash Settlement (a correction can change a route's cash but not the counted notes or deposits, which stay frozen, CS-2.4; blocking would block every later day through PA-8.2).
- PA-8.9 Instead the Cash Settlement route-mismatch and deposit findings come back as `warnings[]` prefixed `Cash settlement: `. They never block and are written into the FINALIZED audit entry.
- PA-8.6 Finalize of a MORNING_SUBMITTED paper checks only transfer rules (every missing pair) and admin collections (no negative): nothing else can have changed since morning submit.
- PA-8.7 / 8.8 In ONE transaction, in this order: client-trays forward outbox row, distributor transfer (immediate; replaces the paper's previous transfer records), dairy-trays forward outbox row. Any failure rolls back the whole finalize. The transfer is the only synchronous propagation and why submit/finalize get the 30 s limit.
- PA-8.11 Every Paper status change (submit, finalize, reopen, revert) and a Collections save that creates or changes a positive `cash_collection` (CD-7.2) advances `order_paper.updated_at`, the token of Cash Settlement (CS-10.2) and Distributor Transfer: an open screen of either is stale (409) on its next save, and the reverse. This is why Paper has no token (PA-11.2). Marking no-operation does NOT advance it.

## Reopen and revert

- PA-9.3 Reopen only unlocks: no readiness check, no chronological rule (an older paper can be reopened while newer ones are finalized), propagation is not undone. Corrections trigger their own recalculation in the owning modules, each refusing a change that strands a later day (CT-6.6, DT-6.5). Reopen and finalize are allowed in any propagation state.
- PA-18.1 / 2.7 Revert (ADMIN, reason, MORNING_SUBMITTED only) is not reopen: it undoes the morning submit before any financial close.
- PA-18.3 Revert goes to NIGHT_SUBMITTED, not REOPENED: nothing was finalized, so no propagation or ledger needs undoing, and NIGHT_SUBMITTED reopens the widest correction surface (delivered quantities, morning and direct collections, deposits, expenses, denominations, purchases, trays, MORNING allocation). REOPENED keeps direct collections, deposits and allocation locked and forbids new order lines (OD-7.11).
- PA-18.4 Revert clears `morning_entry_submitted_at`; the morning-entry-saved flag stays (OD-3.4); a changed MORNING allocation can make saved purchases stale and block the next morning submit (PD-65); no previous-paper or chronological rule. A night submit stays permanent (OD-2.2).
- PA-11.8 `expectedStatus` (finalize, reopen) is checked right after the paper is found, before every other check; omitted = no check.

## Propagation

- PA-10.1 Why: a changed tray balance ripples through later days, so finalize stores an outbox row in the same transaction (cannot be lost). Queue mechanics: CT-10.6, DT-10.5 in `PARKED_RULES.md`.
- PA-10.4 / 10.6 Paper-wide retry (FAILED to PENDING, attempts 0, error cleared) and dismiss (FAILED to DISMISSED, mandatory reason; kept with its error, never retried, never blocks) touch FAILED rows only, are audited only when n > 0, and are not gated by paper status (404 if the paper is missing; PA-10.8). Neither repairs anything: retry fails again if the cause remains; dismiss means the admin accepts later days' balances as they are, or rebuilds them by range recalculation (CT-11.1, DT-11.1). Under a retry/dismiss race, retry reports the rows actually updated, but dismiss reports and audits the FAILED rows it read first (accepted, decided 2026-12-18).
- PA-10.7 / 10.8 When a row reaches DONE, every FAILED row of the same paper, type and resume point with a LOWER id becomes DISMISSED automatically (system action, no audit entry). `enqueue` never creates a second PENDING row for the same paper, type and resume point.
- PA-10.10 `failures[].last_error` is `null` unless the caller is ADMIN, in every summary and paper view (the raw text can name clients and counts).
- PA-10.11 Per-row retry/dismiss act only on a problem row (FAILED, or PENDING/PROCESSING untouched beyond `PROPAGATION_OUTBOX_PROBLEM_AFTER_MS`), else 409. A row whose paper no longer exists can be acted on but is not audited.

## Transactions and readiness

- PA-11.1 Every Paper write and its audit entry is one serializable transaction (generate, submit, finalize, reopen, revert, no-operation, sync, void), so checks and status change see one snapshot. Deliberate exceptions: propagation retry/dismiss use a plain transaction with their audit entry; readiness uses repeatable-read so it never causes serialization failures for employees saving at the same time.
- PA-11.2 Paper endpoints take no `expectedUpdatedAt` (G-1). Double clicks are resolved by the status check plus the serializable transaction: the loser gets 409.
- PA-11.6 Bodyless endpoints (submit-night, submit-morning, propagation retry, sync) ignore a body; endpoints with a declared body (finalize, reopen, ...) reject unknown fields. Deliberate asymmetry.
- PA-19.3 / 19.4 Readiness uses the very same collectors as the real actions, exemptions and PA-8.3 included, so the two disagree only through concurrent edits. For finalize it lists the previous-paper block first, which the real action raises as a 409 before any check. Standing rule: a readiness collector must NEVER write (the database cannot enforce it here; the collectors of the seven modules were reviewed).

## Audit, void

- PA-20.1 One `paper_audit_log` row per Paper action in the same transaction; a call that changes nothing writes nothing; automatic supersession (PA-10.7) is not audited. A user with audit rows cannot be deleted (HI-5): deactivate instead. Audit rows leave only with their paper.
- PA-20.2 Only Paper actions (plus purchase rate recalculation, tray re-evaluation, order reprice) are in `paper_audit_log`. Cash Settlement, Collections, purchase deletes/purge and rate changes are in `change_audit_log` (CS-14.4, CD-1.5, PD-62, OD-10.16).
- PA-20.9 CSV text cells starting with `=`, `+`, `-`, `@`, TAB or CR get a `'` prefix. Exports fail 413 above `PAPER_EXPORT_HARD_LIMIT`.
- PA-21.3 / 21.5 Void: ADMIN, reason, an EMPTY DRAFT only (no order lines, collection rows or vehicle allocations, else 409). One transaction: `paper_void_log` row, propagation rows deleted, paper deleted; sheets, dairy header and audit rows go by cascade; both dates become free. Past DRAFT is revert/reopen business. Why: a stray paper must stop blocking every later finalize (PA-8.2).

## Known limits (accepted, do not "fix") and open items

- PA-14.1 OPEN: `PAPER_TRANSACTION_TIMEOUT_MS` (30 s) is not measured against the largest real paper, a REOPENED re-finalize in particular; no production conflict data. PA-14.10 31 backfill days is accepted but the business may change it. PA-14.11 backfill into already FINALIZED periods is untested on real data.
- PA-14.13 Paper does not stop a day's actions on the "wrong" business day. PA-14.19 no text search on the list. PA-14.20 / 14.24 void checks only order lines, collection rows and allocations; product selections and no-operation marks are deleted without warning (owner to confirm).
- PA-14.21 / 14.25 `Retry-After: 1` on the two "nothing was saved, retry" 409s is matched on message text; one wording change silently drops it. [UNVERIFIED: the literal copy in `all-exceptions.filter.ts` was not re-read.]
- PA-14.22 The no-operation audit entry holds `sheetIds` and `routes` only, so it cannot tell a mark from an unmark. PA-14.26 Route names in Paper views are the LIVE group name (only the sheet's `group_name` is frozen, HI-1).
- Edge behavior as implemented (accepted, decided 2026-12-18): a blank or over-1000-character `reason` is 400 on ANY generate, from the DTO and before the role check, counted in UTF-16 code units (an emoji is 2); a valid `reason` on a non-backfill generate is ignored (audit reason null). Calendar years before 0100 are 400 `Invalid date format` (JS `Date.UTC` maps them to 19xx). A `page` above 100000 is 400.
- Pending tests (not written): time-limit wiring (10 s / 30 s), dismiss-versus-retry race, concurrent re-generate after a new group; the P0 tests (audit outside transaction, swapped outbox order, dropped `is_active` filter on transfer rules, dropped previous-paper FAILED check) were not mutation-checked. The integration project must run with `fileParallelism: false` (the Paper harness purges papers dated 2090 onward).

## Frontend contract (specs: `paper.scenario.ui-context.spec.tsx`, `ui-components`, `revision4-ui`, `api-contract`)

- PA-16 Writes apply the returned paper view without refetching, only `current` reloads (PA-11.7). On any 409 of a status action reload the selected paper and `current`. Send `expectedStatus` on finalize and reopen. Drive the sign-off button from `requiredActions`. Poll propagation until COMPLETE. Reasons are mandatory, trimmed, at most 1000 characters. A "took too long" 409 may simply be repeated.
- PA-16 As implemented (code wins, decided 2026-12-18): only the six status actions reload on a 409; propagation retry and dismiss do not (D-14). Readiness is an on-demand "Check readiness" button; submit and finalize are never gated on it (D-15). [UNVERIFIED: `PaperContext.tsx` not provided; taken from the green UI specs in `PAPER_TEST_COVERAGE.md`.]

Retired and moved IDs: `docs/refactor/paper.CUTLOG.md`, `PARKED_RULES.md` (delete after sign-off).
