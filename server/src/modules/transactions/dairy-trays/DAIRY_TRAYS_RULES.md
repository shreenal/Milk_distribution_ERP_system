# Dairy Trays: RULES

Scope: `modules/transactions/dairy-trays/`. If code and this file disagree, this file wins. If it is silent, STOP and ask.
A behavior change needs a new or amended rule ID, approved by the business owner, before code changes. IDs are stable (code comments and test titles cite them; tests use `DY-nn` scenario ids).
Not repeated here: global rules in `/AGENTS.md` (G-1 token, G-2 atomic saves and timeout, G-3 status gating, G-7 audit, G-8 access, G-9 HTTP); status matrix in `PAPER_STATUS_DESCRIPTOR` (`DAIRY_TRAYS`); messages and limits in `dairy-trays.constants.ts`; request shape in the DTOs; grid columns, rows and totals in `dairy-trays.builder.ts`; ledger key in `dairy-trays.util.ts`; roles and throttles on the controller.

## Model and token

- DT-9.1 The token is the header's own `dairy_tray_paper.updated_at` (`dairyTraysUpdatedAt`), never `order_sheet.client_trays_updated_at`: a Client Trays save never makes a dairy save stale, and the reverse.
- DT-9.2 Dairy-specific part of G-1: the header always carries a token, so an explicit `null` is ALWAYS the normal 409, never a first-save path.
- DT-9.6 The token moves only when stored dairy data really changes: a return save that changes the stored ledger, or a recalculation or cascade that changes at least one stored row. An unchanged recalculation leaves it. A Purchase save that changes Taken advances it WITHOUT sending it, so an open Dairy screen's next save is 409 (intended).
- DT-3.3 GET is strictly read-only: it never creates the header or moves the token; with no header the grid is calculated live and the token is `null`. The header is created only by paper generation, a zero-allocation sign-off (PD-64), a Purchase recalculation, a forward job or range job whose start paper has none, and a cascade step onto a later paper that carries a balance. A return save never creates it.

## Ledger

- DT-6.2 NIGHT and MORNING are independent ledgers: a session's opening comes only from the same session of an earlier paper, night never flows into the same day's morning, a return in one never touches the other. Totals exist per session only (DT-3.7), because a sum would mix two ledgers.
- DT-6.3 Opening = the latest EARLIER stored closing for the key, across gaps, over the whole dairy (no group or vehicle filter), whatever the earlier paper's status. Only non-zero closings carry.
- DT-3.6 / 10.6 GET calculates opening and Taken live and reads only `returned` from storage. Later papers' STORED openings may stay stale until finalize, a cascade or the range job; screens stay self-consistent.
- DT-6.4 / 14.3 Taken = purchase quantities summed per vehicle + session + tray type FIRST, rounded once half-up (three 0.4 = 1). One order unit is one tray. The tray type is the one frozen on the purchase entry (PD-33, OD-10.5): no frozen type = no trays, even if a matching rule exists or is added later (approved policy). Billing never uses this rounding.
- DT-7.1 / 7.2 / 7.3 / 7.5 A line is stored only while opening is non-zero or taken is above 0. A zero purchase is only a calculation key (PD-28), it stores no row. A line holding a positive return is never dropped, hidden or deleted: the change that would do it is refused (DT-6.5). Display mode keeps a stranded row visible; strict mode throws as last safeguard. Every rewrite replaces only THIS paper's rows.
- DT-7.4 / 8.2 / 8.3 An outstanding balance never vanishes because a vehicle or tray type became inactive: the row stays (`readOnly: true`), the tray column stays while it has a line, Returned is not editable there.

## Returns: save and reconcile

- DT-4.6 Returned is the only value an employee enters. An untouched return is 0, stored as 0 (never blank, never cleared to blank). Lines not in the request keep their stored return. The client sends only edited cells (G3); a blank or null cell = 0 (B8).
- DT-4.5 Unknown fields on save and reconcile are STRIPPED by an interceptor that runs before the pipes, not rejected. The range recalculation rejects them (400). Deliberate asymmetry, do not "fix".
- DT-4.7 Shape, duplicate and malformed-token checks (400) run before the transaction, so they win over a missing paper (404) and over a stale token.
- DT-5.3 Check order that changes the outcome: paper (404), status (400), header missing (400, even with a stale or null token), token (409), entries against the server's own ledger (400, all problems together), stored returns vs balance (409), no-op shortcut, write, forward check. The token is compared before the no-op shortcut.
- DT-5.5 / 8.4 Returned must not exceed that line's opening + taken. Carried balance counts, not only today's purchase. So closing can never go negative through a save. Every problem, an unknown cell (DT-5.6) included, comes back together in one 400 `details[]`.
- DT-5.6 A cell the grid does not show (no row for that vehicle + session, or a tray type that is not a column) is rejected. A cell inside an existing row and column with no ledger line accepts only 0 and stores nothing. Grid display and save acceptance follow one rule.
- DT-5.7 / 5.11 Normal save: an entry on an inactive vehicle or tray type is accepted only if it equals the stored value (an echo). Reconcile (`ADMIN`) is the mirror image: only inactive entities may change, an active one is 400. Every other rule is identical.
- DT-5.12 / 4.1 The 2,000 cap is on the ROW total (a save sets the total, it never adds) and holds on both routes. Only the 400 status is binding: the service message is unreachable because the DTO fires first. Accepted: a balance above 2,000 is cleared over several papers.
- DT-6.5 A stored return is never capped, reduced or deleted to make a change fit. A return save, a Purchase save, delete, purge or tray re-evaluation, or a cascade that would leave any stored return above its balance, on this paper or ANY later one, is refused: 409 with details, the Purchase operation rolled back with it, a background job FAILED. Admin rate recalculation never triggers it (rates do not affect trays).
- DT-5.13 A no-op = the calculated ledger equals the stored one (a null stored return reads as 0): `changed: false`, current token, no write, no forward check, no cascade, no audit. A stored row whose opening or taken is out of date counts as a change, so that save refreshes it. A retry of a lost response with the NEW token is such a no-op.
- DT-5.10 / 10.2 The forward dry run over every later paper runs in every editable status (NIGHT_SUBMITTED, REOPENED), on every return save AND on every Purchase write that changes entries. A conflict is 409 and rolls back. The forward cascade job is queued only by a REOPENED return save; a Purchase correction never queues one. Why: otherwise the conflict surfaced days later as a FAILED job that blocks the next finalize (PA-8.4). As implemented (owner: follow the code for now).

## Propagation

- DT-10.1 / 2.4 Any Purchase write that changes entries recalculates this paper's ledger in the same transaction (returns kept exactly as stored, header created if missing), gated by status (400 outside NIGHT_SUBMITTED / REOPENED). A no-op Purchase save does not trigger it.
- DT-10.3 / 11.4 / 11.5 A cascade changes only opening and closing of later papers, never their taken or returned. A non-zero carried balance with no row gets a carry-forward row (returned 0), also across gaps. Later FINALIZED papers are updated WITHOUT reopening. Only the start paper is fully recalculated. Returns of a finalized paper change only after an admin reopen; bulk rebuild only through the range recalculation.
- DT-11.5 A cascade over FINALIZED papers writes NO `change_audit_log` row: the outbox row is the only record of it (as implemented; owner: follow the code for now). The Q3 audit row `DAIRY_TRAYS_FINALIZED_LEDGER_CHANGED` is not implemented for Dairy Trays; HI and PA Q3 are amended accordingly.

## Submission gate (called by Paper)

- DT-12.1 to 12.5 The gate (morning submit, and re-finalize of a REOPENED paper only; never night submit, never finalize of MORNING_SUBMITTED) reports all problems at once in `details[]`: no header, a line with taken > 0 and no stored row, a stored return above balance, a negative closing. It evaluates LIVE values and never waits for background jobs. It never requires returns to be entered (all 0 is valid). A carry-forward line need not be stored to pass. Exception, binding as implemented: a missing header is answered ALONE with the plain header message, no `details[]`, and no other check runs.

## Known limits and open items (do not "fix" without the owner)

- DT-14.1 Every real save, reconcile included, writes one `change_audit_log` row `DAIRY_TRAYS_SAVED` with the acting user and the submitted entries (D1 / G-7); the old "no audit" text is replaced. Not audited: the range recalculation (it logs a count only) and a cascade. Neither admin action asks for a reason. Test DY-103 proves no `paper_audit_log` row and no reason is needed.
- DT-14.4 Unused legacy code stays until a full codebase audit: `getTrayTypes`, `getVehicles`, `getPreviousPaper`, `getPreviousTrayBalances`, `buildTakenMapFromPurchaseEntries`.
- DT-10.10 / 10.11 OPEN: the opening read walks the whole dairy history, every return save and Purchase write walks every later paper inside the 10 s transaction, a range of N papers queues N jobs that each cascade forward. Set-based since H-2 (`DISTINCT ON`, one later-papers query). Measure on the largest real history before go-live; the serialization-monitoring note of CT-10.10 applies [UNVERIFIED: CT-10.10 not read].
- Accepted: lost-response retry with the old token = 409, timeout = 409, any employee may edit any paper (G-1, G-2, G-8; DT-1.4, DT-9.7).
- Pending tests: DY-161 to DY-164 (forward check on NIGHT_SUBMITTED saves and Purchase writes) are not written; DY-83, DY-87, DY-94, DY-95, DY-97 cannot be asserted in the harness.

## Frontend contract (spec: `dairy-trays.scenario.ui.spec.tsx`)

- DT-14.5 On a failed save: stale-token or exhausted-retry 409 = discard the draft and reload; timeout 409 and return-discrepancy 409 = keep the typed values, no reload; 400 = keep edits and show message with details. No refetch on focus or reconnect. After a success the saved values stay and editing is off until the refetch ends. A rejected typed value shows a toast and keeps the old one. No header (token `null`) = no editing, with an explanation.
- DT-8.5 The backend sets `readOnly` on rows of an inactive vehicle; the frontend disables those inputs and trusts `workflow.editable`, never its own status test. DT-3.3 / 14.5 OPEN F-1 (low): after a stale 409 whose reload returns identical rows, the discarded value can reappear (`loadedRows` memo not rebuilt).

Retired and moved IDs: `docs/refactor/dairy-trays.CUTLOG.md`, `PARKED_RULES.md` (delete after sign-off).
