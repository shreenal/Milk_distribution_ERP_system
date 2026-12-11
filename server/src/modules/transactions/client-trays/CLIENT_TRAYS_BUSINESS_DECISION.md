# Client Trays Module: Business Decisions (Source of Truth)

**Scope:** `modules/transactions/client-trays/` only (controller, service, repository, builder, DTOs, `services/*`, constants), plus the shared tray calculation (`TrayCalculationService`) and the ledger key utility it uses for client trays.
**Purpose:** Binding business requirements. A reviewer or developer must NOT infer, assume, or "improve" behavior that is not written here. If code and this file disagree, this file wins. If this file is silent, STOP and ask. See Section 15 (Open Items).
**Rule for changes:** Any behavior change requires a new or amended decision ID below, approved by the business owner, before code changes.

Decision IDs (`CT-n`) are stable. Cite them in code comments, PRs and reviews. "Business decision #n" refers to the numbered list of decisions approved by the business owner; Section 16 maps them to CT IDs.

Where a rule is marked **(as implemented)** it describes existing behavior that was reviewed and kept. It is binding only because the business owner approved leaving it unchanged.

---

## 0. Glossary

| Term                | Meaning                                                                                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Order paper         | One per business day. Holds one sheet per delivery group.                                                                                                       |
| Sheet               | One delivery group's daily sheet (`order_sheet`). Client trays are tracked per sheet.                                                                           |
| Tray                | A returnable crate. One order unit (for example one crate) equals one tray.                                                                                     |
| Tray type           | A brand + colour combination (`master_tray_type`), for example "X Blue".                                                                                        |
| Tray rule           | Master-data rule that maps a product (brand, group, type, packaging) to a tray type.                                                                            |
| Ledger line         | One saved row in `client_tray_transaction` for one sheet + client + tray type + category.                                                                       |
| Ledger key          | Client + tray type + category (CT-5.1).                                                                                                                         |
| Category            | `MILK` or `NON_MILK`. Each category has its own independent tray ledger (CT-6.1).                                                                               |
| Opening             | Trays the client owed at the end of the previous sheet of the same group.                                                                                       |
| Taken               | Trays that went out on this sheet. Calculated from order quantities. Nobody types it.                                                                           |
| Returned            | Trays the client handed back. The only value an employee enters.                                                                                                |
| Closing             | Opening + Taken − Returned. Becomes tomorrow's opening.                                                                                                         |
| Available balance   | Opening + Taken for a ledger line. The most that can be returned (CT-5.5).                                                                                      |
| Frozen field        | Value captured when an order line is created and never changed by later saves (the line's tray type).                                                           |
| Concurrency token   | `order_sheet.client_trays_updated_at`, exposed as `sheet.client_trays_updated_at` on load and `clientTraysUpdatedAt` on save. Sent back as `expectedUpdatedAt`. |
| Cascade             | Background job that refreshes opening and closing balances of later sheets of the same group.                                                                   |
| Return discrepancy  | A stored return that is higher than the line's available balance after a quantity or balance change (CT-6.6). Always refused, never capped or deleted.          |
| Reconciliation      | The admin-only correction of returns on an inactive tray type (CT-5.11).                                                                                        |
| Forward propagation | Background job that fully recalculates a paper's own sheets, then cascades to later sheets.                                                                     |

---

## 1. Access and Roles

**CT-1.1** The sheet view and the save endpoint require login (JWT) and the `EMPLOYEE` role. `ADMIN` also passes via the role hierarchy. _(Authorization unchanged, business decision #31.)_

**CT-1.2** Two Client Trays endpoints require the `ADMIN` role: the range recalculation (CT-11.1, business decision #26) and the inactive tray type reconciliation (CT-5.11, CT-15.5). Both are new. Neither changes any existing endpoint's authorization.

**CT-1.3** Save is throttled to 10 requests per minute per user. Range recalculation and reconciliation are each throttled to 5 requests per minute per user. Sheet view uses the global limit. Exceeding a limit returns 429.

**CT-1.4 No per-group scoping (binding, as implemented).** Any employee (and any admin) may read and save the tray sheet of any group. There is no per-group or per-sheet authorization in Client Trays (same as Orders OD-1.3 and Paper PA-1.3). _(Q7.)_

---

## 2. Workflow: what can be done at each paper status

**CT-2.1 Status matrix (binding, as implemented):**

| Paper status                                                                 | View sheet | Save returns | Grid shows quantities from |
| ---------------------------------------------------------------------------- | ---------- | ------------ | -------------------------- |
| DRAFT                                                                        | Yes        | No           | Ordered                    |
| NIGHT_SUBMITTED, before the morning delivered quantities are saved in Orders | Yes        | Yes          | Ordered                    |
| NIGHT_SUBMITTED, after the morning delivered quantities are saved in Orders  | Yes        | Yes          | Delivered                  |
| MORNING_SUBMITTED                                                            | Yes        | No           | Delivered                  |
| FINALIZED                                                                    | Yes        | No           | Delivered                  |
| REOPENED                                                                     | Yes        | Yes          | Delivered                  |

_(Business decisions #5 and #30: ordered quantities stay in use until morning delivered quantities are saved in Orders; return editing follows the existing paper-status restrictions.)_

**CT-2.2** A save outside NIGHT_SUBMITTED or REOPENED returns HTTP 400 `Tray cannot be edited in the current workflow state`.

**CT-2.3** `workflow.editable` in the sheet view is true only in NIGHT_SUBMITTED and REOPENED.

**CT-2.4** Employees can correct returns during night submission (NIGHT_SUBMITTED). After morning submit, returns can be changed again only if an admin reopens the paper. _(Business decision #5.)_

---

## 3. Sheet View (`GET /client-trays/sheet/:sheetId`)

**CT-3.1** The response contains `sheet` (including `client_trays_updated_at`, the concurrency token, null until the first save), `workflow`, `milkTrayGrid` and `nonMilkTrayGrid`.

**CT-3.2 Sheet not found is 404** `Sheet not found`. A non-numeric sheet id is rejected with 400.

**CT-3.3 Columns.** A pinned "Client" column, then one group per brand ("X Tray"), then one group per colour ("Blue Tray"), each with four sub-columns: Opening, Trays, Returned, Closing. Only Returned is editable, and only for an active tray type (CT-8.4). Field names are `tray_<trayTypeId>_opening`, `tray_<trayTypeId>`, `tray_<trayTypeId>_returned`, `tray_<trayTypeId>_closing`.

**CT-3.4 Rows.** One row per client that has a ledger line in that grid's category (CT-8.1). Every row shows every tray column of its grid, with zeros where the client has no line for that tray type. Rows are sorted by client name.

**CT-3.5 Values.**

- Opening, Trays (taken) and Closing are calculated live from the previous sheet, the order lines and the stored returns. They are not read back from stored opening/taken/closing.
- Returned shows the stored value. An untouched return is 0 (CT-4.6), so the screen never shows an empty return.

**CT-3.6 Totals.** Per grid: client count, and opening, taken, returned and closing per tray type.

**CT-3.7** Milk and non-milk grids are fully independent (CT-6.1). A client with the same tray type in both categories appears in both grids with separate numbers.

---

## 4. Input Validation Rules (save request)

Body: `{ entries: [{ clientId, trayTypeId, category, returned }], expectedUpdatedAt }`

**CT-4.1 Returned quantity (binding).** A whole number from 0 to 2,000. Decimals (`7.5`), negatives, strings (`"5"`), null, and omitted are rejected with 400. The maximum is 2,000 trays for the total return of one ledger row on a sheet (CT-5.12). _(Business decisions #2 and #3, CT-15.6: maximum 2,000, subject to the balance rule in CT-5.5.)_

**CT-4.2 Identifiers.** `clientId` and `trayTypeId` are whole numbers of 1 or more. `category` is required and must be `MILK` or `NON_MILK`.

**CT-4.3 Entries array.** Required, 1 to 5,000 items. An empty array is rejected with 400. _(Business decision #19.)_

**CT-4.4 Duplicates.** The same client + tray type + category more than once in one request is rejected with 400 `Duplicate entry for client X, tray type Y, CATEGORY. Each client, tray type and category can appear only once.` The same client and tray type in different categories is not a duplicate. _(Business decision #18.)_

**CT-4.5 Unknown fields are stripped, not rejected.** Extra properties at the top level and inside each entry are removed before validation. This applies to the Client Trays save endpoint only. _(Business decision #20. This intentionally differs from Orders OD-5.5, which rejects unknown fields.)_

**CT-4.6 Untouched returns are zero, with no save needed (binding).** A return nobody entered is 0 from the moment the ledger line is calculated. It is stored as 0, never as empty, and nothing in the workflow waits for a save to make it 0. On save, every ledger line that is not in the request keeps its stored return. _(Business decision #3, CT-15.4.)_

**CT-4.7 Validation order.** Request-shape checks (CT-4.1 to CT-4.5) and the duplicate check run before the database transaction starts, so a malformed request never touches data. The token check, status check and balance checks run inside the transaction.

**CT-4.8 Frontend checks before sending (binding, UI).** The save button sends nothing while any Returned value is not a whole number from 0 to 2,000, and tells the user which clients are affected. A blank cell counts as 0 (CT-4.6). If the grids have no Returned cell to send (CT-4.3), the user is told there is nothing to save instead of the button doing nothing. The server rules are unchanged and remain the authority. _(Q14.)_

---

## 5. Save (`POST /client-trays/sheet/:sheetId/save`)

**CT-5.1 Ledger key (binding).** A ledger line is identified by sheet + client + tray type + **category**. The database enforces this with a unique key on all four. _(Business decision #9.)_

**CT-5.2 Atomic.** The whole request is one serializable transaction. If anything fails, nothing is saved and the concurrency token is rolled back too. On a database serialization conflict the system makes at most 3 total attempts, then returns 409 `Your request conflicted with another update and could not be completed. Please retry.` A transaction that exceeds its time limit (10 s) saves nothing and returns 409 `The request took too long and nothing was saved. Please retry.` This is accepted as is, the same as Orders OD-6.2. _(Q8.)_

**CT-5.3 Order of checks inside the transaction:** sheet exists (404) → paper status allows editing (400, CT-2.2) → concurrency token compared read-only (409, CT-9) → every entry validated against the server's own calculated ledger (400) → no stored return anywhere above its balance (409, CT-5.13) → if the ledger is unchanged, stop with success (CT-5.14) → token advanced → write → forward conflict check over later sheets (409, CT-5.10); on a REOPENED paper a cascade is then queued (CT-10.2).

**CT-5.4 The server's numbers are authoritative.** Opening, taken and balances are always recalculated on the server. The client sends only returns. Nothing the client sends can change opening or taken.

**CT-5.5 Balance rule (binding).** An entry's `returned` must not exceed that ledger line's available balance (opening + taken). A client may return more than today's delivery, because trays accumulate from earlier days. A client may not return more than the total outstanding, so closing can never become negative through a save. A violation is rejected with 400 and the message lists every offending client and the available balance: `Client "X": 26 <brand> <colour> tray returned exceeds the outstanding balance of 25`. All balance problems in one request are reported together in `details`. _(Business decisions #1 and #4.)_

**CT-5.6 Cell must exist.** An entry for a client or tray type that has no ledger line in that category's grid is rejected with 400 `Tray row not found for client X`. This covers an unknown client, a client with no ledger line in that category, and a tray type that is not a column in that category. A client that does appear in that category's grid, with a tray type that is a column there but that the client has no line for, is accepted only with `returned = 0` (otherwise CT-5.5 rejects it because the available balance is 0).

**CT-5.7 Inactive tray types are read-only for ordinary users.** On the normal save, an entry for an inactive tray type is accepted only if `returned` equals the stored value (the frontend echoing back what it received). A different value is rejected with 400 `Client "X": <brand> <colour> tray is inactive and read-only`. Changing them is the job of the admin reconciliation route (CT-5.11). _(Business decision #10, CT-15.5.)_

**CT-5.8 What is written.** The complete calculated ledger for the sheet: each line gets its opening, taken, the returned value (CT-4.6) and closing. Lines that no longer qualify are removed (CT-7.3). The write is restricted to this sheet.

**CT-5.9 Response** `{ success: true, message: "Tray returns saved successfully", clientTraysUpdatedAt }`, where `clientTraysUpdatedAt` is the NEW token (CT-9.4), or, when the save changed nothing (CT-5.14), the CURRENT token (null if the sheet was never saved). The HTTP status is 200 (CT-13). _(Business decision #16.)_

**CT-5.10 A return save checks later sheets in every editable status; on a REOPENED paper it also queues a cascade (binding, changed; owner approval pending).** A changed closing balance changes the opening balance of every later sheet of the group. After the ledger is written, a save on a NIGHT_SUBMITTED or REOPENED paper therefore checks every later sheet of the group in memory. If any of them would be left with returns above its balance, the whole save is refused with 409 (CT-6.6) and nothing is saved. Otherwise the save succeeds. Only on a REOPENED paper is a forward cascade for this sheet then queued through the existing propagation queue (CT-10.2); on NIGHT_SUBMITTED later sheets are refreshed when the paper is finalized (CT-10.5). Reason: a conflict created on a NIGHT_SUBMITTED paper used to surface only when an admin finalized it, as a FAILED propagation that blocks the next paper's finalize (PA-8.4), possibly days later. A save that changes nothing runs no check (CT-5.14).

**CT-5.11 Reconciling inactive tray types: `POST /client-trays/sheet/:sheetId/reconcile-inactive` (ADMIN only, binding).** The body and every rule are the same as the normal save (token, status, balance rule, limit, cascade on a reopened paper), with one difference: only inactive tray types can be changed. An entry for an active tray type is rejected with 400 `Client "X": <brand> <colour> tray is active. Use the normal save instead of reconciliation`. It is not a way around CT-10.8, because the master data stays unchanged. _(CT-15.5.)_

**CT-5.12 The 2,000 limit is on the row's total (binding).** The limit applies to the total returned for one ledger row (sheet + client + tray type + category). A save sets that total, it does not add to it, so the limit holds across saves. It is checked in the request (CT-4.1) and again in the service, so the admin route is covered too. Over the limit: 400 `Client "X": 2001 <tray> returned exceeds the limit of 2000 per row`. Only the 400 status is binding, not the wording: through the API the request validation (CT-4.1) rejects the value first with the standard validation text, and the service message is a safety net. The same holds for `Tray row not found` (CT-5.6), which reports the first offending entry. _(CT-15.6, Q13.)_

**CT-5.13 A save is refused while any stored return exceeds its balance (binding, approved).** After the submitted entries are applied in memory, the sheet's whole ledger is checked. If any stored return, including rows that are not in the request, is higher than that line's available balance (opening + taken), the save is refused with 409 `This change would leave returned trays higher than the outstanding balance. Correct the returns first, then repeat the change` and a `details[]` list of client, tray and sale date (the CT-6.6 message). Nothing is capped or deleted. The check also runs on the admin reconciliation route (CT-5.11).
Why: CT-6.6 prevents such rows from being created, so they can only come from legacy data. Before this rule, (a) a stored return on a row with no opening balance and nothing taken made every save on that sheet fail with an unexplained 500, and (b) a stored return above its balance on a row that still had activity was written back as a negative closing, which CT-5.5 forbids.
How it is repaired: the sheet view still shows such rows (it never throws). A normal save that sets the stranded return to a value within its balance (0 for a row with no balance) repairs an active tray type. An inactive tray type is repaired through reconciliation (CT-5.11). Rows with a conflict must all be corrected in the same request. This mirrors Dairy Trays DT-5.3.
Status: approved by the business owner (Q10), applied as written. This includes a stranded return on an inactive tray type, which only the admin reconciliation can repair (CT-5.11): until an admin does that, normal saves on that sheet are refused, and the 409 `details[]` names the client and tray.

**CT-5.14 A save that changes nothing is a no-op (binding, new).** After the status check (CT-2.2), the supplied token is compared with the current one read-only; a mismatch is 409 even for a no-op. Then the request is validated and the ledger it would write is calculated (CT-5.8). If that ledger is exactly the one already stored for the sheet (the same rows, and the same opening, taken, returned and closing on every row, with a stored return of empty counting as different from 0), nothing is written, the token is NOT advanced, and no forward dry run runs (in any status) and, on a REOPENED paper, no cascade is queued. The response is success with the CURRENT token (null if the sheet has never been saved), the same as Orders OD-12.8. Otherwise the token is advanced (compare and advance in one statement) and the ledger is written as before. Reason: an unchanged save must not make another editor's valid token stale or queue background work. _(Q1.)_

---

## 6. Ledger Calculation

**CT-6.1 Milk and non-milk ledgers are separate (binding).** Balances are maintained independently per category, even when the same tray type is used in both. A return entered for milk never reduces a non-milk balance. _(Business decision #9.)_

**CT-6.2 Formula.** `Closing = Opening + Taken − Returned`, where an empty return counts as 0.

**CT-6.3 Opening balance (as implemented, extended by category).** The closing balance of the immediately previous sheet of the SAME delivery group (latest earlier sale date), per client + tray type + category. Only non-zero closings carry forward. **Balances carry across gaps (binding, CT-15.7):** for each client + tray type + category, the opening is the most recent earlier closing in the same group, even when the immediately previous sheet has no line for it. If the latest earlier closing is 0, or there is none, opening is 0. A client who changes group starts from 0 in the new group; this only happens for a client with no open balance (CT-6.7)."

**CT-6.4 Taken is aggregated before rounding (binding).** Quantities of all order lines for the same client + tray type + category are summed first and rounded once, half-up. They are NOT rounded line by line. Examples: three lines of 0.4 crates total 1.2 crates and give 1 tray; 10.5 crates gives 11 trays; 10.4 gives 10. _(Business decision #6. This replaces the old per-line rounding for Client Trays.)_

**CT-6.5 Ordered vs delivered quantity (binding, as implemented).**

- Ordered quantity is used in DRAFT, and in NIGHT_SUBMITTED until the morning delivered quantities have been saved in Orders.
- Delivered quantity is used after that, and always in MORNING_SUBMITTED, FINALIZED and REOPENED.
- A cancelled line contributes 0.
- A line with no delivered quantity entered yet contributes 0 once delivered quantities are in use.

**CT-6.6 A correction that would leave returns above the balance is blocked (binding).** Closing can never go negative, and a stored return is never capped or reduced to make it fit. If a quantity correction (an Orders save, a cascade, or an admin recalculation) would leave any stored return higher than that line's available balance, on this sheet or on any later sheet of the group, the change is refused until the returns are corrected first.

- An Orders save: refused with 409, nothing is saved, and the response lists each client, tray and the sale date: `2026-01-05, client "X": 5 <tray> returned but only 3 outstanding`. This is checked in the same transaction as the Orders save, so no half-applied correction exists. The check also covers every later sheet of the group, in every status (CT-10.2).
- A return save (NIGHT_SUBMITTED or REOPENED): refused with 409 in the same way (CT-5.10).
- A background cascade or admin recalculation that meets a conflict: the job fails and shows as FAILED, with the same list in `last_error`, in the paper propagation status. Nothing is capped. After the returns are fixed the admin retries the failed job.
  _(CT-15.1.)_

**CT-6.7 A client with an open tray balance cannot change group (binding, superseded by OD-10.9).** A client's delivery_group_id cannot change while its latest stored closing balance in the current group is non-zero for any tray type and category (409). Record the returns first, then move the client. No balance transfer between groups exists or is needed. (Supersedes the earlier decision that the balance moves with the client, Q11.)

---

## 7. Ledger Row Management

**CT-7.1 A ledger line exists only while it carries activity (binding).** A line is kept if its opening is non-zero OR its taken is greater than 0. _(Business decisions #7 and #12.)_

**CT-7.2 Zero-activity lines are removed, but never with a positive return (binding).** A line is removed whenever opening and taken are both 0 and its return is 0. A line that still holds a positive return is never removed or hidden. The change that would do so is refused instead (CT-6.6). The ledger builder also refuses to drop such a row as a last safeguard. _(Business decision #11, CT-15.2.)_

**CT-7.3 Obsolete rows are deleted safely (binding).** Whenever a sheet's ledger is rewritten, stored lines that are not part of the newly calculated ledger are deleted. This includes the case where the new ledger is empty. Deletion is restricted to the sheet being written. _(Business decision #13.)_

**CT-7.4 Historical balances are never dropped because of master data (binding).** An outstanding balance is never removed merely because the client, product or tray type is no longer active. _(Business decision #14.)_

---

## 8. Visibility of Clients and Tray Types

**CT-8.1 Who appears (binding).** A client appears in a category's grid if it has a ledger line in that category: a non-zero opening balance, or taken greater than 0 on the current sheet. This includes a new client receiving deliveries with no previous balance. _(Business decision #7.)_

**CT-8.2 Outstanding balances stay visible (binding).** A client with an outstanding balance remains visible even with no current order lines, and even if the client is inactive or has moved to another group (balances left behind by group moves made before OD-10.9 existed stay visible in the old group). Client names are looked up by id regardless of status. _(Business decision #8.)_

**CT-8.3 A client with no balance and no delivery on this sheet is not shown**, even if they appear on other sheets.

**CT-8.4 Inactive tray types with open balances stay visible as read-only columns.** The Returned column for an inactive tray type is not editable, so employees can see and reconcile historical balances without changing them. _(Business decision #10.)_

**CT-8.5 Tray-type columns** shown in a grid are exactly the tray types that have a ledger line in that category.

**CT-8.6 Inactive tray types keep accruing trays taken (binding, as implemented).** Trays that physically go out are recorded whatever the tray type's status: an order line frozen to an inactive tray type still produces taken on it, and new lines can still be frozen to it while an active tray rule points to it. That balance is returned only through the admin reconciliation (CT-5.11). Retiring a tray type is therefore a master-data procedure: repoint or deactivate its tray rules first (CT-10.8). _(Q3.)_

---

## 9. Concurrency Token

**CT-9.1 Sheet-level (binding).** The token is `order_sheet.client_trays_updated_at`. Concurrency control stays at the sheet level, not per client or per row. _(Business decision #17.)_ **Which writes advance it (binding, as implemented):** only a tray save that changes the ledger (CT-5.14), including the admin reconciliation. Orders recalculation, cascades, propagation and range recalculation rewrite ledger rows without advancing it. This is safe because every save is validated against the server's own live numbers (CT-5.4): a screen made stale by those writes cannot save a return above the balance, it receives the CT-5.5 error. _(Q2.)_

**CT-9.2 Mandatory (binding).** `expectedUpdatedAt` is required on every save.

- **Omitted → always 400.** It is never treated as `null`.
- **Explicit `null`** is accepted only for the first save on a sheet whose token is still empty. If a token already exists, `null` produces the normal 409.
- **A value** must be ISO-8601 and equal the current token, else 409. A malformed value is 400 `Invalid expectedUpdatedAt`.
- A missing or stale token is rejected. There is no unchecked save path.
  _(Business decision #15. Same contract as Orders OD-12.7.)_

**CT-9.3 Stale response.** 409 `Client Trays data has changed since you last loaded it. Please refresh and re-apply your changes before saving again.`

**CT-9.4 Save returns the new token (binding).** The frontend replaces its local token with `clientTraysUpdatedAt` and can save again without reloading. _(Business decision #16.)_

**CT-9.5 Rollback.** The token is advanced inside the same transaction as the data. If the save fails for any reason, the token is rolled back with it.

**CT-9.6 Token format and lost response (binding, as implemented).** A token value must be ISO-8601. Any parseable ISO-8601 string is accepted (a full timestamp is what the API returns); a well-formed value that differs from the current token is 409, an unparseable one is 400. If a save succeeded but its response never reached the client, a retry with the old token returns 409; there is no idempotency key and an identical payload is not recognised as already applied. The user reloads and re-checks. Same as Orders OD-12.9 and OD-12.10. _(Q9.)_

**CT-9.7 Frontend reload rules (binding, UI).** After a failed save: (a) 409 stale token, unique-key race or exhausted serialization retries: the sheet changed, so the frontend discards the unsaved edits and reloads; (b) 409 `took too long and nothing was saved`: edits are kept, no reload; (c) 409 return discrepancy (the response carries `details[]`): nothing changed, so edits are kept, no reload, and the user corrects the returns; (d) 400: edits are kept. The sheet query is not refetched on window focus or on reconnect, so the token cannot change under unsaved edits. It does refetch when the page mounts (a fresh mount starts with no edits); no other component may mount an observer of the same query key while a sheet has unsaved edits. Switching between normal and reconciliation mode discards edits and reloads. _(Q6, Q15.)_

---

## 10. Recalculation and Propagation

**CT-10.1 Orders-driven recalculation (as implemented).** After every Orders save that processes entries, the affected sheet's ledger is recalculated in the same transaction (opening from the previous sheet, taken from the order lines, returns preserved exactly as stored, including empty). A failure rolls back the Orders save. The same transaction then runs the forward conflict check over the later sheets of the group (CT-10.2); a conflict also rolls back the Orders save.

**CT-10.2 Reopened corrections propagate forward (binding).** When delivered quantities are corrected on a REOPENED paper, the affected sheet is recalculated and a forward cascade is queued in the same transaction. The same applies when returns are saved on a REOPENED paper (CT-5.10). The cascade refreshes opening and closing of every later sheet of the same delivery group, whatever its paper status (CT-11.4). The conflict check in CT-6.6 over those later sheets runs for every Orders save that processes entries and for every return save, in any status (DRAFT included for Orders), in the same transaction (changed; owner approval pending). Only a REOPENED paper also queues the cascade. For the latest sheet of a group there is no later sheet and the check is a single lookup. _(Business decision #25. Verified: the existing outbox → queue → processor mechanism handles delivered-quantity corrections and is reused unchanged.)_

**CT-10.3 What a cascade changes and what it never changes (binding, as implemented).** Later sheets receive only refreshed opening and closing balances. Their taken and returned values are never touched by someone else's correction. Only the corrected sheet is fully recalculated. A later sheet whose stored rows already equal the refreshed ledger (same rows, and the same opening, taken, returned and closing on every row, as in CT-5.14) is not rewritten, so a cascade that changes nothing for a sheet leaves its rows untouched (changed). _(Business decision #28, verified in code.)_

**CT-10.4 Carry-forward rows.** A cascade creates a ledger line on a later sheet for a client whose carried-forward balance is non-zero and who has no line yet. Because balances carry across gaps (CT-6.3), this also applies when earlier sheets in between had no line for that client. A carry-forward line has a return of 0 (CT-4.6).

**CT-10.5 Finalizing a paper queues a forward propagation** for that paper: every sheet of the paper is fully recalculated, then each group's later sheets are cascaded. _(As implemented.)_

**CT-10.6 Reliability of queued jobs (as implemented).**

- The job request is stored in an outbox row in the same database transaction as the change, so it cannot be lost.
- A relay dispatches pending outbox rows every 5 seconds. Duplicate pending requests for the same target are merged.
- Each job runs in a serializable transaction in chunks of 20 sheets and resumes where it stopped.
- A job is retried up to 5 times with exponential backoff, then marked FAILED.
- A row stuck in PROCESSING for 2 minutes is re-queued.
- Progress, failures and retry are visible through the existing paper propagation endpoints.
- The list of a paper's sheets is read in a fixed order (by sheet id) so a resumed job never skips a group.

**CT-10.7 Eventual consistency.** Later sheets are refreshed in the background, shortly after the change. Between the change and job completion, later sheets can show the previous opening. The propagation status endpoints show whether a paper still has work in progress.

**CT-10.8 Master data is not changed while a paper is being worked on (binding, operational).** No tray rule, tray type or other master-data change is made while a paper is in progress. This is a business procedure, not enforced by code.A tray type's brand and colour are additionally locked in code once it appears in any order line, purchase entry or tray ledger row (OD-10.15), because the ledgers carry no label of their own.Because stored tray types are never re-resolved (CT-14.4), a rule change made mid-paper affects only lines created afterwards on that paper, not the ones already there. _(Business decision #24.)_

**CT-10.9 Opening-balance lookup cost (binding, operational).** The opening-balance lookup reads the group's earlier ledger rows and runs on every view, save, Orders recalculation and cascade step. `order_sheet.group_id` is indexed for it (migration `20261029_order_sheet_group_index`). Nothing else changes now. Before go-live the lookup, a 31-day range recalculation and a forward propagation are measured on the largest real group history; if they approach the transaction time limit, the design (a look-back limit or a stored current-balance table) is decided then as a new decision. The forward conflict check of CT-10.2 now runs on every Orders save and return save; for a sheet that has later sheets it reads all of them inside the transaction, so it is measured together with the lookup. _(Q12, CT-15.9.)_

**CT-10.10 Opening lookup and forward check are set-based (binding, new, H-2).** The opening-balance lookup uses `DISTINCT ON` in the database (one row per client + tray type + category, newest earlier sheet of the group) instead of reading the whole history into memory. The forward conflict dry run (CT-5.10, CT-10.2) reads all later sheets of the group and their ledger rows in one query. Results are identical to the former per-sheet walk. Not changed: a cascade step still calls the opening lookup once per later sheet (bounded by the chunk size of 20, CT-10.6), so a stored current-balance table remains the next step if CT-15.9 measurements show it is needed. Operational: the app runs two papers at once under SERIALIZABLE, so the ledger reads can take many predicate locks. Before go-live monitor the serialization-failure rate (SQLSTATE 40001 in the logs) during a load test of two active papers, and raise `max_pred_locks_per_transaction` / `max_pred_locks_per_relation` if false conflicts appear.
---

## 11. Administrative Recalculation and Correction

**CT-11.1 `POST /client-trays/recalculate` (ADMIN only).** Body: `{ fromDate, toDate }`, both `YYYY-MM-DD` sale dates, inclusive. Queues a forward propagation (CT-10.5) for every paper whose sale date is in the range. Response `{ papersQueued, fromDate, toDate, operations }`, where `operations` lists `{ paperId, operationId }` for each queued job. `operationId` is the propagation outbox row, so every run can be followed, including any failure and its reason, in the existing paper propagation status (`GET /papers/:id/propagation`). It returns immediately; the work runs in the background. _(Business decision #26, CT-15.3.)_

**CT-11.2 Date rules.** Both dates must be real calendar dates in `YYYY-MM-DD` form (else 400). `fromDate` must not be after `toDate` (400). The range cannot exceed 31 days (400). A range with no papers is valid and queues nothing.

**CT-11.3 Effect.** Each paper in the range has all its sheets fully recalculated (taken from the order lines at their stored tray types, returns preserved). No tray rules are consulted (CT-14.4). Every later sheet of the same group, including sheets outside the range, has opening and closing refreshed (CT-10.3).

**CT-11.4 Finalized historical sheets change only through an explicit administrative process (binding).** Reopening a paper is admin-only. Returns and delivered quantities of a finalized sheet can be changed only after an admin reopens the paper. Tray balances of finalized sheets can be rebuilt in bulk only through CT-11.1. No employee-level action alters a finalized sheet.

**CT-11.5 Correction cascades may update derived balances on finalized sheets (binding).** A cascade started by an authorized correction (a reopened paper's quantity or return change, or the admin range recalculation) updates opening and closing on later FINALIZED sheets without reopening them. It never changes their taken or returned values. The only record of the operation is its propagation outbox row (type, paper, status, attempts, last error, time), which is the operation-level tracking. No per-entry audit trail is added (CT-14.1). _(Business decisions #25 and #27, CT-15.3.)_

---

## 12. Submission and Finalization Gates (validators owned by Client Trays)

**CT-12.1 Night submit: no tray ledger check (amended by PA-6.3).** Night submit no longer requires a tray ledger line. A sheet may legitimately have none (it orders only non-tray products, or less than one tray in total). `validateTrayCalculationExists` and its `Tray calculation failed` error remain in the code but Paper no longer calls them.

**CT-12.2 No return-completeness check (binding).** Because an untouched return is 0 (CT-4.6), morning submit and re-finalize no longer require returns to be entered or saved. The check and its error `Tray returns incomplete for: ...` are removed. _(CT-15.4. This replaces business decision #29, which asked for every incomplete client to be listed, because nothing can be incomplete any more.)_

**CT-12.3** Submission still depends on the return rules that remain: a return can never exceed its balance (CT-5.5) and a conflicting correction is blocked (CT-6.6).

---

## 13. HTTP Status Conventions

| Situation                                                                                                                                                                                                                                 | Status    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Format/validation errors, wrong paper status, over-return, return over the 2,000 limit, inactive tray type changed (normal save), active tray type (reconciliation), duplicate entry, unknown tray row, empty entries, invalid date range | 400       |
| Sheet not found                                                                                                                                                                                                                           | 404       |
| Stale or missing-match token, serialization retry exhausted, return discrepancy (CT-6.6, CT-5.13)                                                                                                                                         | 409       |
| Not authenticated / lacks role                                                                                                                                                                                                            | 401 / 403 |
| Throttled                                                                                                                                                                                                                                 | 429       |
| Successful save, reconciliation or range recalculation (including a save that changed nothing)                                                                                                                                            | 200       |

---

## 14. Data Model and Audit

**CT-14.1 No per-entry audit trail at this stage.** Who changed which return, and when, is not recorded. _(Business decision #32.)_

**CT-14.2 Fields removed.** `client_tray_transaction.remarks`, `client_tray_transaction.expected_trays_taken` and `order_sheet.client_tray_morning_saved_at` are removed. The existing `updated_at` timestamps are considered sufficient. _(Business decisions #33, #34, #35.)_

**CT-14.3 Field added.** `client_tray_transaction.category` (required). Existing rows are backfilled by inferring the category; the migration stops if a row cannot be inferred and that row must be resolved manually.

**CT-14.4 Frozen tray type (binding, amended).** An order line's tray type is captured when the line is created and is never changed afterwards, by later tray-rule changes or by any recalculation, cascade or reopen (OD-10.5). A line created while no tray rule matched stores no tray type and stays "no tray" permanently: no ledger calculation consults tray rules afterwards, so a rule added later affects only lines created after it. There is no re-evaluation for order lines. (Purchase entries have an admin-only re-evaluation, PD-34, which is outside this module.) (Business decision #21; Q4 superseded by OD-10.5.)

**CT-14.5 Tray rule matching (binding, as implemented, clarified).** Rules are consulted only when a line or purchase entry is created, and by the admin purchase re-evaluation (PD-34). A rule matches when each of its brand, product group and product type is either empty (wildcard) or equal to the product's. If the rule applies to packaging (applies_to_packaging = true, the default), the product's packaging type must also equal the rule's. If it does not apply to packaging (false), packaging is ignored and the rule matches any packaging. The most specific matching rule wins (most filled-in fields, the packaging type counting as a field). Among equally specific rules, the lowest rule id wins. Overlapping or ambiguous wildcard rules are left as they are. A product with no matching rule produces no trays. The default true is deliberate: a rule written for a brand and group does not count products of a different packaging as trays. (Business decisions #22 and #23.)

---

## 15. Open Items

| ID      | Item                                                                                                                                                                                                                                          | Current behavior                                               |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| CT-15.8 | The balance transfer when a client moves group (CT-6.7) is decided but not implemented. It needs a design for recording the transfer (opening balances are derived only from sheet ledgers) and a hook in the client master-data update flow. | The balance stays in the old group; the new group starts at 0. |
| CT-15.9 | Cost of the opening-balance lookup and of propagation is not yet measured on real history (CT-10.9).                                                                                                                                          | Index added; no behavior change.                               |

A new ambiguity must be recorded here and decided before any code change.

### Resolved items

| Former item                                                        | Decision                                                                                                        | Where it is now           |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | ------------------------- |
| CT-15.1 Negative closing after an upstream correction              | Block conflicting quantity corrections until the return discrepancy is resolved. Never silently cap returns.    | CT-6.6, CT-5.10, CT-10.2  |
| CT-15.2 A return disappearing with its row                         | Never silently delete a row that has a positive recorded return.                                                | CT-7.2, CT-6.6            |
| CT-15.3 "Explicit administrative correction process"               | Authorized correction cascades may update derived balances on finalized sheets, with operation-level tracking.  | CT-11.1, CT-11.4, CT-11.5 |
| CT-15.4 Carry-forward lines and the completeness check             | Untouched returns are zero without requiring a save.                                                            | CT-4.6, CT-12.2           |
| CT-15.5 Reconciling an inactive tray type                          | Inactive tray types stay read-only for ordinary users. A controlled administrative reconciliation route exists. | CT-5.7, CT-5.11, CT-1.2   |
| CT-15.6 Scope of the 2,000 limit                                   | The limit is on the total return for the logical ledger row on the sheet, across saves.                         | CT-4.1, CT-5.12           |
| CT-15.7 Clients with a balance but no line on a day                | Outstanding balances carry across gaps, using the most recent applicable prior balance.                         | CT-6.3, CT-10.4           |
| Save that changes nothing                                          | A no-op: no write, no token advance, no cascade                                                                 | CT-5.14                   |
| Which writes advance the token                                     | Only tray saves that change the ledger; saves are revalidated on live numbers                                   | CT-9.1                    |
| New taken on an inactive tray type                                 | Keeps accruing; returned through reconciliation                                                                 | CT-8.6                    |
| Line with no tray type at creation                                 | Stays "no tray" permanently; never resolved from live rules (OD-10.5)                                           | CT-14.4                   |
| Success status                                                     | 200 for save, reconcile and recalculate                                                                         | CT-13, CT-5.9             |
| Frontend reload on 409                                             | Reload on stale, race, exhausted retries; keep edits on timeout and discrepancy                                 | CT-9.7                    |
| Who may edit which sheet                                           | Any employee, any group                                                                                         | CT-1.4                    |
| Timeout response                                                   | 409, as Orders                                                                                                  | CT-5.2                    |
| Token format, lost-response retry                                  | Any parseable ISO-8601; retry gets 409                                                                          | CT-9.6                    |
| Stranded-return rule (CT-5.13)                                     | Approved as written                                                                                             | CT-5.13                   |
| Client moves group with an open balance                            | Balance moves with the client (not yet implemented)                                                             | CT-6.7, CT-15.8           |
| Opening-balance lookup at scale                                    | Index added; measure before go-live                                                                             | CT-10.9, CT-15.9          |
| Wording of rejections                                              | Only the 400 status is binding                                                                                  | CT-5.12                   |
| Frontend validation and empty save                                 | Validate before sending; say when there is nothing to save                                                      | CT-4.8                    |
| Sheet-query refetch policy                                         | No refetch on focus or reconnect; refetch on mount only                                                         | CT-9.7                    |
| Dead code (`validateTrayCalculationExists`, `calculateTraysTaken`) | Left in place until every caller is ruled out                                                                   | CT-12.1                   |
| Balance transfer on group move                                     | Not needed: the move is refused while a balance is open                                                         | CT-6.7                    |

---

## 16. Change Log (this version)

| ID                                       | Type                             | Summary                                                                                                                                                                                                                                                         |
| ---------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CT-5.5 / 4.1 / 6.6                       | Changed                          | Return may exceed today's delivery but not the available balance. Max 2,000. Untouched returns are 0 (#1, #2, #3, #4)                                                                                                                                           |
| CT-6.4                                   | Changed                          | Quantities aggregated per client, tray type and category before a single rounding (#6)                                                                                                                                                                          |
| CT-6.5 / 2.1 / 2.4                       | Kept                             | Ordered-until-morning-saved workflow and status restrictions (#5, #30)                                                                                                                                                                                          |
| CT-8.1 / 8.2 / 7.1                       | Changed                          | Visibility follows tray balances and current activity; outstanding balances stay visible (#7, #8)                                                                                                                                                               |
| CT-5.1 / 6.1 / 3.7                       | Changed                          | Milk and non-milk ledgers are separate (#9)                                                                                                                                                                                                                     |
| CT-8.4 / 5.7                             | Changed                          | Inactive tray types with balances stay visible, read-only (#10)                                                                                                                                                                                                 |
| CT-7.2 / 7.1 / 7.3 / 7.4                 | Changed                          | Zero-activity rows removed; meaningful rows kept; obsolete rows deleted safely even if the set is empty; history never dropped (#11, #12, #13, #14)                                                                                                             |
| CT-9.1 to 9.5                            | Changed                          | Mandatory sheet-level token, new token returned on save (#15, #16, #17)                                                                                                                                                                                         |
| CT-4.4 / 4.3 / 4.5                       | Changed                          | Duplicate entries rejected, empty saves rejected, unknown fields stripped (#18, #19, #20)                                                                                                                                                                       |
| CT-14.4 / 14.5                           | Kept                             | Frozen tray type, lowest-id tie-break, overlapping rules unchanged (#21, #22, #23)                                                                                                                                                                              |
| CT-10.8                                  | Documented                       | No master-data changes during an active paper (#24)                                                                                                                                                                                                             |
| CT-10.2 / 10.3 / 10.6                    | Verified / Changed               | Existing propagation reused. Return edits on reopened papers now queue a cascade. Sheet list read in fixed order (#25, #28)                                                                                                                                     |
| CT-11.1 to 11.4                          | Changed                          | Admin range recalculation. Finalized history changes only through admin process (#26, #27)                                                                                                                                                                      |
| CT-12.2                                  | Superseded                       | Listing every incomplete client (#29) was replaced by removing the completeness check (CT-15.4)                                                                                                                                                                 |
| CT-1.1                                   | Kept                             | Authorization unchanged (#31)                                                                                                                                                                                                                                   |
| CT-14.1 / 14.2 / 14.3                    | Changed                          | No audit trail. `remarks`, `expected_trays_taken`, `client_tray_morning_saved_at` removed. `category` added (#32, #33, #34, #35)                                                                                                                                |
| CT-6.6 / 5.10 / 7.2                      | Changed                          | Quantity corrections that would leave returns above the balance are blocked, returns are never capped or silently deleted (CT-15.1, CT-15.2)                                                                                                                    |
| CT-11.1 / 11.4 / 11.5                    | Changed                          | Admin recalculation returns tracked operation ids. Correction cascades may update finalized sheets (CT-15.3)                                                                                                                                                    |
| CT-4.6 / 12.2 / 12.3                     | Changed                          | Untouched returns are 0 with no save required. Completeness check removed (CT-15.4). Replaces business decision #29                                                                                                                                             |
| CT-5.7 / 5.11 / 1.2                      | Changed                          | Inactive tray types read-only for ordinary users. Admin reconciliation route added (CT-15.5)                                                                                                                                                                    |
| CT-4.1 / 5.12                            | Changed                          | 2,000 limit applies to the row's total return across saves (CT-15.6)                                                                                                                                                                                            |
| CT-6.3 / 10.4                            | Changed                          | Balances carry across gaps using the most recent prior balance (CT-15.7)                                                                                                                                                                                        |
| CT-5.13 / 5.3                            | New (approved)                   | Save refused with 409 while a stored return exceeds its balance; replaces an unexplained 500 on legacy stranded returns and stops negative closings being written                                                                                               |
| CT-5.14 / 5.3 / 5.9                      | New                              | A save that changes nothing is a no-op; the token is compared read-only first and advanced only when there is something to write (Q1)                                                                                                                           |
| CT-13 / 5.9                              | Changed                          | Save, reconcile and recalculate return 200 (Q5)                                                                                                                                                                                                                 |
| CT-9.7 / 9.6 / 9.1                       | New                              | Frontend reload rules, token format and lost response, which writes advance the token (Q2, Q6, Q9, Q15)                                                                                                                                                         |
| CT-1.4 / 5.2 / 5.12                      | Documented                       | No per-group scoping, timeout 409, rejection wording not binding (Q7, Q8, Q13)                                                                                                                                                                                  |
| CT-8.6 / 14.4                            | Documented                       | Inactive tray types keep accruing; a null tray type is resolved from live rules (Q3, Q4)                                                                                                                                                                        |
| CT-4.8                                   | New (UI)                         | Values validated and an empty save reported before sending (Q14)                                                                                                                                                                                                |
| CT-6.7 / 6.3 / 8.2 / 15.8                | New (decided, not implemented)   | A client moved to another group takes its open balance along (Q11)                                                                                                                                                                                              |
| CT-5.10 / 5.3 / 5.14 / 6.6 / 10.1 / 10.2 | Changed (owner approval pending) | The forward conflict check runs on every return save and every Orders save, in any editable status. The cascade is still queued only on a REOPENED paper. A conflict is now refused at the employee's click instead of failing at the admin's finalize (PA-8.4) |
| CT-10.3                                  | Changed                          | A cascade no longer rewrites a later sheet whose rows are already correct                                                                                                                                                                                       |
| CT-10.9                                  | Clarified                        | The cost of the forward check is part of the pre-go-live measurement                                                                                                                                                                                            |
| CT-10.9 / 15.9                           | New                              | `order_sheet.group_id` index; opening-balance lookup to be measured before go-live (Q12)                                                                                                                                                                        |
| CT-14.4                                  | Amended (doc matches code)       | A line with no stored tray type is never resolved from live rules; supersedes Q4 (OD-10.5)                                                                                                                                                                      |
| CT-14.5                                  | Clarified                        | Rules are used at creation time only; applies_to_packaging meaning and its default stated                                                                                                                                                                       |
| CT-8.6 / CT-10.8 / CT-11.3               | Amended                          | Wording follows CT-14.4                                                                                                                                                                                                                                         |
| CT-6.7 / 6.3 / 8.2 / 15.8                | Superseded                       | OD-10.9 refuses the move instead of transferring the balance and OD-6.13                                                                                                                                                                                        | Changed | Forward conflict check covers later sheets in every status, as CT-10.2 |
