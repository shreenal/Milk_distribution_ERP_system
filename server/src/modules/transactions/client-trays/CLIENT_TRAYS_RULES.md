# Client Trays: RULES

Scope: `modules/transactions/client-trays/`. If code and this file disagree, this file wins. If it is silent, STOP and ask.
A behavior change needs a new or amended rule ID, approved by the business owner, before code changes. IDs are stable (code comments and test titles cite them).
Not repeated here: global rules in `/AGENTS.md` (G-1 token, G-2 atomic, G-5 no-operation, G-7 audit, G-8 access, G-9 HTTP); roles, throttles, status matrix, payload shapes, columns and messages in the controller, DTOs, `workflow.builder` and `client-trays.constants.ts`; the closing formula in `chk_ctt_closing`.

## Ledger model

- CT-6.1 / 5.1 / 3.7 One ledger per (sheet, client, tray type, category). MILK and NON_MILK are fully independent, even for the same tray type: a milk return never reduces a non-milk balance. The unique key has all four columns.
- CT-3.5 The sheet view calculates opening, taken and closing live (previous sheet, order lines, stored returns). It never reads the stored opening, taken or closing. Only Returned is read as stored.
- CT-6.3 Opening = the most recent EARLIER closing of the same group for that client + tray type + category, even across sheets with no line for it (CT-15.7). No earlier closing = 0. A client who changes group starts at 0 in the new group.
- CT-6.4 Taken = quantities of all order lines of one (client, tray type, category) are SUMMED first and rounded ONCE, half-up. Never round line by line (0.4 + 0.4 + 0.4 crates = 1 tray).
- CT-6.5 Ordered quantity until the morning delivered quantities are saved in Orders (and always in DRAFT); delivered quantity after that and in MORNING_SUBMITTED, FINALIZED, REOPENED. A cancelled line = 0. A line with no delivered quantity = 0 once delivered quantities are in use.
- CT-14.4 A line's tray type is frozen when the line is created. No recalculation, cascade, reopen or tray-rule change re-resolves it. A line created with no matching rule stays "no tray" forever; a rule added later affects only later lines. (Rule matching: PARKED_RULES.md, tray-rules.)
- CT-8.6 Inactive tray types keep accruing taken (trays that physically left are recorded). They are returned only through reconciliation (CT-5.11). Retiring a tray type = repoint or deactivate its rules first (CT-10.8).
- CT-4.6 A return nobody entered is 0 from the moment the line exists: stored as 0, never empty (B8, NOT NULL default 0; a blank or null in a request = 0). No save is needed, so there is no "returns incomplete" gate (CT-12.2). A save keeps the stored return of every line not in the request.

## Rows and visibility

- CT-7.1 / 7.2 / 7.3 A line exists only while opening is non-zero OR taken > 0. A zero-activity line is removed, but NEVER one holding a positive return: that change is refused instead (CT-6.6), and the builder refuses to drop such a row as a last safeguard. On every rewrite, stored lines not in the new ledger are deleted (an empty new ledger too), only for the sheet being written.
- CT-7.4 / 8.2 An outstanding balance is never dropped or hidden because the client, product or tray type is inactive, or the client moved group. Names are looked up by id regardless of status.
- CT-8.1 A client is in a grid only if it has a line in that category (non-zero opening or taken > 0). A client with no balance and no delivery is not shown. Columns are the tray types with a line in that category, inactive ones included, read-only (CT-8.4).

## Save

- CT-5.3 Order of checks: duplicate entries and shape (before the transaction, CT-4.7) -> token syntax (400) -> in the transaction: sheet (404), no-operation (400), paper status (400), token compare (409), every entry against the server's ledger (400), stored returns above balance anywhere (409, CT-5.13), unchanged ledger = no-op (CT-5.14), advance token, write, forward check (CT-5.10).
- CT-5.4 The server's numbers are authoritative. The client sends only returns; it cannot change opening or taken.
- CT-5.5 A return may not exceed that line's available balance (opening + taken). It MAY exceed today's delivery (trays accumulate). 400 listing every offending client with the balance, all together in `details`. A client in the grid with a tray type it has no line for accepts only 0. An entry for a client or tray type with no ledger line in that category = 400 "Tray row not found".
- CT-5.12 The 2000 cap is on the row's TOTAL return (a save sets the total, never adds). Checked in the DTO and again in the service so reconciliation is covered. Only the 400 status is binding, not the wording.
- CT-4.5 Unknown fields are STRIPPED, not rejected, on this endpoint only (deliberately unlike Orders OD-5.5).
- CT-5.7 On the normal save an inactive tray type is accepted only if `returned` equals the stored value (the UI echoing it back); a different value = 400.
- CT-5.11 `POST .../reconcile-inactive` (ADMIN): same rules as the normal save, except ONLY inactive tray types may change (an active one = 400). It does not bypass CT-10.8.
- CT-5.13 A save is refused (409 + `details[]`) while ANY stored return on the sheet, rows not in the request included, exceeds its balance. Nothing is capped or deleted. Only legacy data can do this. Repair: a normal save sets it within balance (an inactive tray type needs reconciliation); all conflicting rows in the same request. Until then every save on that sheet is 409.
- CT-5.14 A save that changes nothing (same rows and same opening, taken, returned, closing; a stored NULL counts as different from 0) writes nothing, does NOT advance the token, runs no forward check and queues no cascade. It returns the CURRENT token (null if never saved). A mismatching token is still 409 first (G-1).
- CT-9.1 Only a tray save that changes the ledger (reconcile included) advances `client_trays_updated_at`. Orders recalculation, cascades, propagation and range recalculation rewrite rows WITHOUT advancing it. Safe because every save is validated against live numbers (CT-5.4): a stale screen gets the CT-5.5 error, never a bad balance.

## Corrections and propagation

- CT-6.6 A correction that would leave a stored return above its balance, on this sheet or ANY later sheet of the group, is refused until the returns are fixed. Returns are never capped or reduced. Orders save: 409, nothing saved, lists client, tray and sale date. Return save: 409 the same way. Background cascade or admin recalculation: the job FAILS with the list in `last_error`; fix the returns, then retry (PA-10.4).
- CT-5.10 / 10.2 (owner approval pending) The forward conflict check over later sheets runs in the SAME transaction on every Orders save that processes entries and every return save that changes the ledger, in every editable status (DRAFT included for Orders). Only a REOPENED paper then also queues the cascade (`CLIENT_TRAYS_CASCADE_FROM_SHEET`). On NIGHT_SUBMITTED later sheets refresh at finalize. Why: a conflict made at night used to fail only at the admin's finalize (PA-8.4), days later. Tests T-158 to T-162 are specified, not written.
- CT-10.1 After every Orders save that processes entries the sheet's ledger is recalculated in the same transaction (returns exactly as stored). A failure or conflict rolls back the Orders save.
- CT-10.3 A cascade changes only opening and closing of later sheets; their taken and returned are never touched. A later sheet whose rows already equal the refreshed ledger is not rewritten. Only the corrected sheet is fully recalculated.
- CT-10.4 A cascade creates a line (return 0) on a later sheet for a client with a non-zero carried balance and no line yet, also across gaps.
- CT-10.7 Later sheets are refreshed in the background, so shortly after a change they can show the previous opening. The paper propagation status shows whether work is pending.
- CT-11.3 Range recalculation (`POST /client-trays/recalculate`, ADMIN, max 31 days) fully recalculates every paper in range at the STORED tray types (no rules consulted) and refreshes every later sheet of the same groups, also outside the range. It returns `operationId`s to follow in `GET /papers/:id/propagation`.
- CT-11.4 / 11.5 A finalized sheet changes only through an admin process: reopen, or the range recalculation. A cascade from an authorized correction updates opening and closing of later FINALIZED sheets without reopening them, never taken or returned. Its record is the outbox row, plus one `change_audit_log` row `CLIENT_TRAYS_FINALIZED_LEDGER_CHANGED` (HI Q3) in the same transaction, with the trigger paper id and the changed ledger rows (before and after).
- CT-6.7 A client whose latest stored closing in the current group is non-zero for any tray type and category cannot change group (409, `clients.service.ts`, OD-10.9). No transfer between groups exists or is needed. Balances left behind by moves made before this rule stay visible in the old group (CT-8.2). Not covered by a Client Trays test (T-157 is a stale `it.todo`).
- CT-10.8 Operational, not enforced: no tray rule, tray type or other master-data change while a paper is being worked on. A tray type's brand and colour are locked in code once used (OD-10.15).

## Frontend contract (specs: `client-trays.scenario.ui.spec.tsx`)

- CT-4.8 Send only edited Returned cells of active tray types, with the sheet's token. A value that is not a whole number 0..2000 sends nothing and names the clients. Blank = 0. Nothing editable = "Nothing to save". The server stays the authority. (T-120 to T-127, T-151, T-152)
- CT-9.7 After a failed save: 409 stale token, unique-key race or exhausted retries = discard edits and reload; 409 "took too long" = keep edits; 409 with `details[]` (return discrepancy) = keep edits, no reload; 400 = keep edits. (T-123, T-124, T-148 to T-150)
- CT-9.7 No refetch on focus or reconnect, so the token cannot change under unsaved edits. No other component may observe the same query key while edits exist (accepted residual risk, T-129 partial). Switching normal and reconcile mode discards edits and reloads. Reconcile mode is ADMIN only.
- CT-9.7 Current limit (D-17): the UI tells the 409 kinds apart by the response body (`details[]`, or the text "took too long and nothing was saved"). A wording change breaks it.

## Known limits (accepted, do not fix)

- CT-9.6 A lost response then retry = 409. CT-1.4 no per-group scoping. CT-5.2 timeout = 409 at 10 s.
- CT-12.1 `validateTrayCalculationExists` and `calculateTraysTaken` are dead code, left until every caller is ruled out. Night submit needs no tray line (PA-6.3).
- CT-10.9 / 10.10 OPEN (CT-15.9): the opening lookup (`DISTINCT ON`, one query for all later sheets; `order_sheet.group_id` is indexed), a 31-day range recalculation and a forward propagation are NOT yet measured on the largest real group. A cascade step still calls the lookup once per later sheet (chunks of 20). Before go-live: measure, and watch SQLSTATE 40001 with two active papers; raise `max_pred_locks_per_transaction` if false conflicts appear. If too slow, a look-back limit or stored balance table is a NEW decision.
- Doc drift fixed here: PA-20.2 still says tray-return edits are not audited; since D1 every real save writes `CLIENT_TRAYS_SAVED` (G-7).

Retired and moved IDs: `docs/refactor/client-trays.CUTLOG.md`, `PARKED_RULES.md` (delete after sign-off).
