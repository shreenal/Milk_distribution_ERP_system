# Vehicle Allocation: RULES

Scope: `modules/transactions/vehicle-allocation/`. If code and this file disagree, this file wins. If it is silent, STOP and ask.
A behavior change needs a new or amended rule ID, approved by the business owner, before code changes. IDs are stable (code comments cite them; tests use `V-nn` scenario ids).
Not repeated here: global rules in `/AGENTS.md` (G-1 token, G-2 atomic saves and timeout, G-7 audit, G-8 access, G-9 HTTP); status matrix in `PAPER_STATUS_DESCRIPTOR.editableExecutionSessions`; messages and limits in `vehicle-allocation.constants.ts`; request shape in the DTOs; grid in `vehicle-allocation.builder.ts`.

## Sessions and token

- VA-2.2 NIGHT and MORNING are independent plans, both editable in DRAFT. Night submit locks NIGHT only and leaves a saved MORNING plan untouched.
- VA-2.4 / 7.7 REOPENED never edits allocations (it corrects delivery, not planning). A locked session rejects reconcile like save; its evidence stays frozen.
- VA-9.1 One token per paper AND session (`vehicle_allocation_paper.updated_at`), separate from Orders.
- VA-9.2 Part of G-1: explicit `null` is valid only while no allocation paper exists. The first save is a plain INSERT, never an upsert, so two first saves cannot both win.
- VA-9.6 / 6.6 The token guards allocation edits only. An Orders change does not move it; it is caught live by staleness detection. No background job reacts to order changes.

## Requirements and grid

- VA-13.3 Required = sum of ORDERED qty (never delivered) per distributor + category + product of the session. The distributor is the line's stored `supplier_distributor_id`, never the product link.
- VA-3.3 A product with zero total demand is not a column, required key or coverage line. `groupSummaries` deliberately keeps zero columns and the milk packaging level (VA-3.4).
- VA-3.8 A deactivated product with demand stays required, allocatable and counted.
- VA-3.7 GET is read-only: no write, no token move, no cleanup.
- VA-3.5 / 3.9 Editable session: invalid rows are not drawn, only listed. Locked session: EVERY saved row is drawn, including inactive vehicles, so master edits cannot make a finished plan vanish.

## Save

- VA-4.1 Qty 0..10000 per cell, at most 2 decimals, rejected never rounded. `null` / `""` = 0 (B8). OMITTED `allocatedQty` = 400, so a client bug cannot delete a row. The per-product total has no cap.
- VA-4.5 Vehicle capacity is never validated. Do not add it.
- VA-4.7 / 4.6 Shape validation runs before the paper lookup (bad body for a missing paper = 400, not 404).
- VA-5.3 In the transaction: paper (404), session status (400), token (409), duplicates, vehicles, distributors/products, links, required, one-distributor, deletion confirmation, write. Unlike other modules, duplicates are checked AFTER the token.
- VA-5.1 / 5.4 A save is the whole session. Explicit 0 deletes without confirmation. A stored valid row OMITTED from the payload = 400 `droppedAllocations` unless `confirmDeletions: true`. `[]` over stored rows is an omission, not a confirmation.
- VA-5.5 The confirmed resend carries the same token; changed data = 409.
- VA-5.6 Only qty > 0 is stored (`chk_va_qty`). 0 for a cell with no row is a no-op.
- VA-5.8 Vehicle, distributor and product must exist on EVERY entry, zeros included. A vehicle must be active only when qty > 0, so a stranded row can be cleared with 0.
- VA-5.7 / 5.9 Active product link and positive demand are required only when qty > 0.
- VA-5.10 One vehicle takes a category from ONE distributor per session (its gatepass names one). MILK and NON_MILK may differ. Zero entries do not count.
- VA-5.12 Under- and over-allocation save. Completeness is enforced only at submit.
- VA-5.17 The distributor's own `is_active` is never checked. The active link is the whole boundary. Do not add a distributor status check.
- VA-5.14 Each row stores `required_qty_at_save`. Write by diff, never delete-all: Purchase holds `source_allocation_id`.
- VA-5.15 / 5.16 No change in rows, snapshots or anomalies = `changed: false`, current token, no write. A changed requirement with the same qty IS a change (snapshot refreshed).

## Stale rows and anomalies

- VA-6.1 Invalid = vehicle inactive, else not required, else link inactive (first match is the recorded reason, VA-4.7). Stale but valid = requirement differs from the snapshot by more than 0.005. A null snapshot is never judged.
- VA-6.4 Never change a quantity for the employee. A stale row clears only when the planner saves again.
- VA-6.3 / 7.1 Invalid rows are removed by the next save or reconcile, AFTER evidence is stored (one record per cell). Not by GET, submit or master-data edits.
- VA-6.5 After a link is deactivated the row is removed and cannot be re-created until the link is active. Links are never repointed (OD-8.9).
- VA-7.2 / 7.3 FLAGGED becomes RECONCILED on a LATER write where the product is covered or no longer required. A cell flagged in this transaction (again or first time) is never reconciled in it. There is no manual dismiss.
- VA-7.4 Reconcile removes invalid rows and closes resolved flags. It changes no quantity or snapshot.
- VA-7.6 RECONCILED records are kept. A re-flag reuses the cell's record and loses the earlier episode (accepted: it is warning data, not audit).

## Submission gate (called by Paper)

- VA-8.1 / 8.4 Night checks NIGHT, morning checks MORNING. Both layers always run and are reported together. The gate never cleans up.
- VA-8.2 Coverage: allocated = required within 0.005 for every product with demand. Invalid rows do not count, as in the editable grid. No demand + empty plan passes.
- VA-8.3 / 7.5 Integrity: any invalid row, stale row, FLAGGED anomaly or distributor split blocks, even if coverage passes. So a flag always needs one more save or reconcile.
- B10 / F-13 No-operation sheets add no demand. Submit ignores stored rows that are not required only because their demand is on such a sheet. Those rows follow the normal VA-6.3 path: evidence is stored and the row is removed on the next save or reconcile.

## Cross-module

- VA-13.1 This module never writes to Purchase. Purchase derives orphan and stale state at read time (PD-7, PD-37). [UNVERIFIED: Purchase code not read]
- VA-12.1 (amended D1, F-10) Every real save and reconcile writes `change_audit_log`. Anomaly records are not an audit trail.

## Known limits and open items (do not "fix" without the owner)

VA-9.7 lost-response retry = 409; the same payload with the new token is a no-op. VA-5.2 timeout = 409 at 10 s.
VA-13.2 OPEN: GET, saves and the gate load every order line of the paper, and updates run one row at a time. Measure on the largest real paper before go-live (V-150 is a todo).
`getOrCreateVehicleAllocationPaper` is unused and is an upsert: never wire it (breaks VA-9.2).
Tests not written: V-190 (changed link does not move demand).

## Frontend contract (spec: `vehicle-allocation.scenario.ui.spec.tsx`) [UNVERIFIED: client source not read]

- VA-14.1 / 14.3 Keep the loaded token; send one whole-session request, 0 for cleared cells; resend with `confirmDeletions` only after the user confirms.
- VA-14.2 / 14.4 Show the warning and completion state; use the new token before the next save (the current screen gets it by refetch).
- VA-14.5 On failure: "data changed" 409 = discard and reload; timeout 409 and 400 = keep edits. No refetch on focus or reconnect. The timeout is recognised by the text "took too long".
- VA-14.6 / 7.7 Offer Reconcile only when the session is editable, something is invalid or flagged, and there are no unsaved edits.

Retired IDs: `docs/refactor/vehicle-allocation.CUTLOG.md` (delete after sign-off).
