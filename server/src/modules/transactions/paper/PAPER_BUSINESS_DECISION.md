# Paper Module: Business Decisions (Source of Truth)

**Scope:** `modules/transactions/paper/` only (controller, service, repository, `paper-date.util.ts`, `services/paper-validation.service.ts`, DTOs, constants), plus the paper's own workflow block (`WorkflowBuilder.buildPaperWorkflow`), the status transitions in `WorkflowStateService.validateTransition`, and the `DISMISSED` propagation status / retry and dismiss methods of `PropagationOutboxRepository`.
**Purpose:** Binding business requirements. A reviewer or developer must NOT infer, assume, or "improve" behavior that is not written here. If code and this file disagree, this file wins. If this file is silent, STOP and ask. See Section 14 (Open Items).
**Rule for changes:** Any behavior change requires a new or amended decision ID below, approved by the business owner, before code changes.

Decision IDs (`PA-n`) are stable. Cite them in code comments, PRs and reviews. Section 15 lists what changed in this version. Sections 17 to 20 were added in the previous version (their IDs are `PA-17.x` to `PA-20.x`). Revision 2 (the decisions that followed the behavioral specification discovery) amends the IDs listed in Section 15 and adds `PA-10.7`, `PA-10.8` and `PA-14.16`; where this file used to disagree with the implementation, this version follows the implementation.Revision 3 adds PA-5.7 to PA-5.9, PA-10.9, PA-19.6, PA-20.6 and PA-14.19 (Section 15). Revision 4 adds PA-4.11, PA-5.10, PA-5.11, PA-10.10 to PA-10.13, PA-11.7 to PA-11.9, PA-20.7 to PA-20.9 and Section 21 (void), amends PA-1.1, PA-1.2, PA-4.7, PA-5.2 to PA-5.4, PA-5.7, PA-8.5, PA-9.4, PA-10.2 to PA-10.6, PA-11.6, PA-12, PA-17.5, PA-18.2 and PA-20.1, and resolves PA-14.15 (Section 15).

**Reference pattern:** Paper owns no business data of its own. It decides WHEN the day may move to the next stage by asking the other modules whether they are ready, and it triggers the follow-up work on finalize. Where this file says "as in Orders / Client Trays / Collections / Vehicle Allocation / Purchase / Dairy Trays / Cash Settlement", the behavior is defined in `ORDERS_BUSINESS_DECISION.md` (OD-n), `CLIENT_TRAYS_BUSINESS_DECISION.md` (CT-n), `COLLECTION_BUSINESS_DECISION.md` (CD-n), `VEHICLE_ALLOCATION_BUSINESS_DECISION.md` (VA-n), `PURCHASE_BUSINESS_DECISION.md` (PD-n), `DAIRY_TRAYS_BUSINESS_DECISION.md` (DT-n) and `CASH_SETTLEMENT_BUSINESS_DECISION.md` (CS-n). Paper never re-implements their rules; it only calls their gates. Distributor Transfer has no decision file; what Paper relies on is in PA-8.7, PA-8.8 and PA-8.11.

---

## 0. Glossary

| Term               | Meaning                                                                                                                                                        |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Paper              | `order_paper`: one record per business day. Everything else (sheets, allocation, purchases, trays, cash, transfers) hangs off it and is deleted with it.       |
| Order date         | The day orders are taken. Always sale date minus 1.                                                                                                            |
| Sale date          | The day the goods are delivered and sold. Rates are resolved as of this date. Unique per paper.                                                                |
| Sheet              | One delivery group's sheet on the paper (`order_sheet`). One per group, created at generation.                                                                 |
| No-operation sheet | A sheet an employee marked as "this route has no business on this paper" (`order_sheet.no_operation`, PA-17).                                                  |
| Status             | `DRAFT`, `NIGHT_SUBMITTED`, `MORNING_SUBMITTED`, `FINALIZED`, `REOPENED`.                                                                                      |
| Readiness check    | A read-only gate that Paper asks another module to run before a status change.                                                                                 |
| Propagation        | Background recalculation of client-tray and dairy-tray balances for later days, recorded as outbox rows and run by a queue worker.                             |
| Outbox row         | One `propagation_outbox` record. Status `PENDING`, `PROCESSING`, `DONE`, `FAILED` or `DISMISSED`.                                                              |
| Workflow block     | `{ status, activeExecutionSession, canSubmitNight, canSubmitMorning, canFinalize, canReopen, canRevertMorning, canMarkNoOperation }`. Advisory only (PA-13.2). |
| Delivery paper     | The paper whose SALE date is today (IST). It is delivered and completed today. It was generated yesterday.                                                     |
| Ordering paper     | The paper whose SALE date is tomorrow (IST). Orders are taken for it today.                                                                                    |
| Backfill           | Generating a paper for a sale date earlier than the ordering paper's (PA-4.8).                                                                                 |
| Warning            | A finding that is reported and recorded but never blocks (PA-8.9).                                                                                             |

---

## 1. Access and Roles

**PA-1.1** All Paper endpoints require login (JWT). Employee endpoints also pass for `ADMIN` through the role hierarchy.

| Endpoint                                                                                                                            | Role                                         |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `POST /papers` (generate)                                                                                                           | EMPLOYEE (a past `date` needs ADMIN, PA-4.8) |
| `GET /papers/current`, `GET /papers`, `GET /papers/:paperId`                                                                        | EMPLOYEE                                     |
| `GET /papers/:paperId/propagation`                                                                                                  | EMPLOYEE                                     |
| `GET /papers/:paperId/readiness`                                                                                                    | EMPLOYEE                                     |
| `PUT /papers/:paperId/sheets/no-operation`, `POST /papers/:paperId/sheets/sync`                                                     | EMPLOYEE                                     |
| `POST /papers/:paperId/submit-night`, `submit-morning`                                                                              | EMPLOYEE                                     |
| `POST /papers/:paperId/finalize`, `reopen`, `revert-morning`                                                                        | ADMIN                                        |
| `POST /papers/:paperId/propagation/retry`, `propagation/dismiss`, `GET /papers/propagation/problems`                                | ADMIN                                        |
| `GET /papers/:paperId/audit`                                                                                                        | ADMIN                                        |
| `GET /papers/:paperId/progress`                                                                                                     | EMPLOYEE                                     |
| `GET /papers/by-date/:date`, `GET /papers/stuck`                                                                                    | EMPLOYEE                                     |
| `POST /papers/:paperId/void`, `GET /papers/voided`                                                                                  | ADMIN                                        |
| `POST /papers/propagation/:outboxId/retry`, `POST /papers/propagation/:outboxId/dismiss`, `GET /papers/propagation/problems/export` | ADMIN                                        |
| `GET /papers/audit`, `GET /papers/audit/export`, `GET /papers/:paperId/audit/export`                                                | ADMIN                                        |

**PA-1.2** Throttles, per user per minute and per endpoint (each endpoint has its own counter): generate, submit-night, submit-morning, finalize, reopen, revert-morning,propagation retry and propagation dismiss (paper-wide and per row), void and the three CSV exports 10; no-operation, sheet sync 20; readiness 30. The other endpoints use the global limit. Exceeding a limit returns 429.

**PA-1.3** Every authenticated employee may read every paper, including propagation status and readiness. There is no per-group or per-branch scoping of paper reads. _(As implemented, kept; confirmed in revision 2.)_ The audit log is admin-only (PA-20.3).

---

## 2. Workflow: statuses and transitions

**PA-2.1 Transitions (binding):**

```
DRAFT -> NIGHT_SUBMITTED -> MORNING_SUBMITTED -> FINALIZED -> REOPENED -> FINALIZED
              ^                     |
              '-- revert (admin) ---'   (PA-18)
```

No step can be skipped. The only ways back are reopen (from FINALIZED) and revert (from MORNING_SUBMITTED, PA-18). Any other transition is rejected with 400 `Cannot transition from X to Y`.

**PA-2.2 Status matrix of the Paper actions (binding):**

| Paper status      | Generate            | Submit night | Submit morning | Finalize | Reopen   | Revert morning | Mark no-operation |
| ----------------- | ------------------- | ------------ | -------------- | -------- | -------- | -------------- | ----------------- |
| DRAFT             | returns it (PA-4.3) | Yes          | No (400)       | No (400) | No (400) | No (400)       | Yes               |
| NIGHT_SUBMITTED   | returns it          | No (409)     | Yes            | No (400) | No (400) | No (400)       | No (400)          |
| MORNING_SUBMITTED | returns it          | No (409)     | No (409)       | Yes      | No (400) | Yes            | No (400)          |
| FINALIZED         | returns it          | No (409)     | No (409)       | No (409) | Yes      | No (400)       | No (400)          |
| REOPENED          | returns it          | No (409)     | No (409)       | Yes      | No (409) | No (400)       | No (400)          |

**PA-2.3 "Already done" is 409, "wrong stage" is 400, "missing" is 404.** Examples: submitting night on a non-DRAFT paper is 409 `Night entries were already submitted (paper is X)`; finalizing a NIGHT_SUBMITTED paper is 400.

**PA-2.4 What each status unlocks in the other modules (context only; each module's own file is binding):**

| Paper status      | Orders                          | Vehicle Allocation | Collections           | Client Trays, Purchase, Dairy Trays | Cash Settlement                                            |
| ----------------- | ------------------------------- | ------------------ | --------------------- | ----------------------------------- | ---------------------------------------------------------- |
| DRAFT             | ordered qty, add/remove product | NIGHT and MORNING  | night                 | no                                  | no                                                         |
| NIGHT_SUBMITTED   | delivered qty                   | MORNING only       | night, morning        | yes                                 | expenses, denominations, direct collections, bank deposits |
| MORNING_SUBMITTED | no                              | no                 | admin only            | no                                  | no                                                         |
| FINALIZED         | no                              | no                 | no                    | no                                  | no                                                         |
| REOPENED          | delivered qty only (OD-2.3)     | no (VA-2.4)        | night, morning, admin | yes                                 | expenses and denominations only                            |

**PA-2.5 FINALIZED means "financially closed", not "everything downstream is settled" (binding).** When a paper is finalized, its own figures are final and committed. Client-tray and dairy-tray balances of LATER days are refreshed in the background (Section 10) and may still be in progress or failed. Anything that consumes a finalized paper must read propagation status (PA-8.5) before treating later days' tray balances as settled.

**PA-2.6 History is in the audit log (binding, replaces the former "no audit trail" rule).** The paper row keeps its milestone timestamps (`night_entry_submitted_at`, `morning_entry_submitted_at`, `finalized_at`, `reopened_at`) and only the LATEST `reopen_reason`. `finalized_at` is overwritten on every re-finalize, and `reopened_at` / `reopen_reason` stay on the row after re-finalize. These columns are therefore "latest value" fields only. Who did what, when and why, and the full history of every action, is in the audit log (Section 20).

**PA-2.7 Reverting is not reopening.** Revert (PA-18) undoes the morning submit before any financial close. Reopen unlocks a financially closed paper. They are separate actions with separate rules.

---

## 3. Dates

**PA-3.1 Business timezone is `Asia/Kolkata` (binding).** Every date decision uses the Indian calendar day, whatever the server's own timezone. 12:30 am IST belongs to the new day even though it is still the previous day in UTC.

**PA-3.2 Order date and sale date (binding).** Sale date = order date + 1 day, for every paper, including backfilled ones. Both are unique in the database, so two papers can never exist for the same day. Both are stored as calendar dates. The offset has one source (`DATE_CONFIG.GENERATION_SALE_DATE_OFFSET_DAYS`); the repository no longer adds its own +1.

**PA-3.3 Two papers are alive at the same time (binding).** The delivery paper (sale date = today) is being completed. The ordering paper (sale date = tomorrow) is being ordered. `GET /papers/current` returns both by name (PA-5.1).

**PA-3.4 Strict dates.** A date input must be `YYYY-MM-DD` and a real calendar date. `2026-02-31` and `2026-1-5` are rejected, because JavaScript would silently roll Feb 31 into March. A bad shape is rejected by the DTO (400 `date must be in YYYY-MM-DD format`); a well-formed but impossible date is 400 `Invalid date format`.

**PA-3.5** `DATE_CONFIG.MAX_FUTURE_DAYS`, the `SUCCESS_MESSAGES` block, `ERROR_MESSAGES.INVALID_PAPER_ID` and `ERROR_MESSAGES.NO_PAPERS_FOUND` exist in the constants file but nothing uses them. They are not rules. Responses carry no success message.

---

## 4. Generate (`POST /papers`)

Body: optional `{ date?: "YYYY-MM-DD", reason?: string }`. The frontend normally sends no body. Unknown fields are rejected (400).

**PA-4.1 Which dates can be generated (binding, changed).** `date` is the SALE date. Without `date`, the ordering paper (tomorrow, IST) is generated. A `date` later than that is rejected: 400 `Papers cannot be generated for a future date. The latest date that can be generated is YYYY-MM-DD`. A `date` earlier than that is a backfill (PA-4.8). (This replaces the former "current business day only" rule.)

**PA-4.2 What is created (binding).** In one serializable transaction: the paper in DRAFT; one sheet per ACTIVE delivery group, each copying that group's delivery session; the dairy-tray header for the paper (the Dairy Trays gate at morning submit fails without it, PD-64); and one audit entry (PA-20). If there is no active group: 400 `No active groups found to generate sheets`, and nothing is created.

**PA-4.3 Generating twice is safe (binding).** If a paper with that sale date already exists, it is returned and no second paper is created, whatever its status and whatever the caller's role. The response carries the paper's real `status` and `workflow`. Nothing is audited for a call that returns an existing paper, except when it adds sheets to a DRAFT paper (PA-4.4).

**PA-4.4 A group activated after generation gets its sheet while the paper is DRAFT (binding).** When generate is pressed again on an existing DRAFT paper, a sheet is created for every active group that has none. Existing sheets are never changed or removed. Once the paper is past DRAFT it is returned unchanged and no sheet is added. **Adding sheets is audited (revision 2):** one `GENERATED` entry with `from_status` and `to_status` DRAFT and `details`: `saleDate`, `existingPaper: true`, `sheetsAdded` (count) and `groupIds`. A call that adds nothing writes nothing.

**PA-4.5 A group deactivated after generation keeps its sheet.** Its sheet is subject to the readiness checks like any other, except as PA-6.5 / PA-7.5 allow.

**PA-4.6 Concurrent generation.** Two requests for the same date can both pass the "exists" check. The unique sale date makes the loser fail; the loser then re-reads by sale date and returns the winner's paper. A unique violation that finds no paper for that date is NOT treated as success and is re-thrown. The violation is recognised in all the shapes the database driver can surface (`P2002`, `23505`, and the driver-adapter variants), as in the repositories.

**PA-4.7 Response** is the paper view of PA-11.7 plus `created`: `true` when this call created the paper, `false` when it returned an existing one (PA-4.3, PA-4.4). The HTTP status is 200 (PA-12). "No active group" stays 400 (PA-4.2).

**PA-4.8 Backfill (binding, new).** A paper for a past sale date can be generated when it was missed. Rules, checked only when a paper would actually be CREATED (PA-4.3):

1. The caller must be `ADMIN` (else 403 `Only an administrator can generate a paper for a past date`). The role is that of the authenticated user, loaded from the database on every request (never the `role` claim inside the token), so a demotion or promotion takes effect at once.
2. `reason` is mandatory, trimmed, at most 1000 characters (else 400 `A reason is required to generate a paper for a past date`).
3. The date is within the backfill window (PA-4.9).
4. The paper is created exactly like any other (PA-4.2) and the audit entry is `GENERATED_BACKFILL` with the reason.
   Sheets are created for the groups that are active NOW, not as they were on that date. Rates are resolved as of the paper's own sale date (OD-9.1), so historical rates apply.

**PA-4.9 Backfill window (binding, accepted value).** A paper can be generated at most `DATE_CONFIG.MAX_BACKDATE_DAYS` (31) days before the ordering date. Older: 400 `A paper can only be generated up to 31 days back`. 31 is accepted as the current value (the same size as the tray recalculation window, CT-11.2); measurement is still pending (PA-14.10).

**PA-4.10 What a backfilled paper means for the days after it (binding, accepted trade-off).**

- Tray opening balances are calculated live from the latest earlier closing and carry across gaps (CT-6.3, DT-6.3), so the backfilled paper's own screens are correct from the start.
- Later papers' STORED openings become stale until the backfilled paper is finalized. Finalize queues the forward propagation, which refreshes opening and closing on every later sheet, including FINALIZED ones, without reopening them (CT-11.5, DT-11.5).
- If a later paper holds a return that would exceed its refreshed balance, that propagation job FAILS with the list in `last_error` (CT-6.6, DT-6.5). It then shows in the propagation problems list and blocks the next finalize (PA-8.4) until an admin fixes the cause and retries, or dismisses it (PA-10.6).
- Sequential finalization (PA-8.2) checks only the nearest earlier paper. A backfilled paper can therefore be finalized after papers that come after it were finalized. This is the one accepted exception to "days close in order", and it exists only because of backfill.

**PA-4.11 Sheet sync (binding, new in revision 4).** `POST /papers/:paperId/sheets/sync` (EMPLOYEE, no body) creates a sheet for every active group that has none, exactly as PA-4.4 does on a repeated generate, and audits it the same way (`GENERATED`, `existingPaper: true`). Only while the paper is DRAFT (else 400 `Sheets can only be synced while the paper is DRAFT (paper is X)`); 404 if missing. Response: the paper view plus `sheetsAdded` (0 when nothing was missing). PA-4.4 itself is unchanged.
---

## 5. Read Endpoints

**PA-5.1 `GET /papers/current` (binding, replaces `GET /papers/today`).** Returns the two papers that are alive today, by name:
`{ dates: { delivery, ordering }, delivery, ordering }`.
`dates.delivery` is today (IST) and `dates.ordering` is tomorrow. `delivery` is the paper whose sale date is today, `ordering` the paper whose sale date is tomorrow. Each is `{ paper, workflow, propagation }` or `null` when that paper does not exist. The workflow flags are always the paper's real ones. The old `type: TODAY | LATEST` answer and its read-only workflow are removed: a paper is never presented as "latest", and the screen decides what to offer from `delivery`, `ordering` and their workflow flags. A `null` `ordering` means "generate it" (PA-4.1); a `null` `delivery` means it was missed and an admin can backfill it (PA-4.8). The server decides "today" per request; a screen left open across IST midnight shows the old day until it reloads (PA-14.16).

**PA-5.2 `GET /papers/by-date/:date` (changed in revision 4).** The date is parsed strictly (400 `Invalid date format`) and matched against the SALE date. Missing paper: 404 `Order paper not found`. Returns the paper view (PA-11.7). `GET /papers` no longer takes `date`: it is list-only, and `?date=` is rejected like any unknown parameter (PA-5.4).

**PA-5.3 `GET /papers`.** Paginated list, newest sale date first: `{ total, page, pageSize, items: [{ paper, workflow }] }`. Items carry no sheets and no propagation. When no paper exists the answer is 200 with `total: 0` and `items: []` (never 404).

**PA-5.4 Paging rules (binding):**

| Input                                               | Result        |
| --------------------------------------------------- | ------------- |
| `page` omitted                                      | 1             |
| `page` 0 or negative                                | treated as 1  |
| `page` or `pageSize` not an integer (`abc`, `1.5`)  | 400           |
| `pageSize` omitted or 0                             | 50            |
| `pageSize` above 200                                | 200           |
| `pageSize` negative                                 | 1             |
| `page` above 100000, or `pageSize` above 2147483647 | 400           |
| an empty value (`?page=`)                           | as if omitted |

The response echoes the page and size actually applied.
Parameters arrive as text. A parameter the endpoint does not document is 400, and so is a repeated one, so a typo such as `?stauts=` can never silently return an unfiltered list. The same applies to the audit, problems and stuck endpoints.

**PA-5.5 `GET /papers/:paperId`** returns `{ paper (with sheets), workflow, propagation }`, or 404 `Order paper not found`.

**PA-5.6 Paper id format.** A URL id must be digits only, 1 to 2147483647, otherwise 400 `Invalid id`. `007` is accepted as 7. The same rule now holds for every module (OD-4.3).

**PA-5.7 List filters and sort (binding, new in revision 3).** `GET /papers` (without `date`) accepts optional `status`, `dateFrom`, `dateTo` and `order`:

| Parameter            | Rule                                                                                                                                            |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `status`             | One of `DRAFT`, `NIGHT_SUBMITTED`, `MORNING_SUBMITTED`, `FINALIZED`, `REOPENED`, exactly as written. Anything else is 400.                      |
| `dateFrom`, `dateTo` | Strict `YYYY-MM-DD` (PA-3.4), compared with the SALE date, both ends inclusive. Each may be given alone. `dateFrom` later than `dateTo` is 400. |
| `order`              | `asc` or `desc`. Default `desc` (newest sale date first, as before).                                                                            |

An empty value (`?status=`) means "not given". A repeated parameter is 400. `total` counts the filtered set, and `page` / `pageSize` apply after the filter (PA-5.4).`date` is not a parameter of this list (PA-5.2). With none of them given the answer is unchanged. There is no free-text search: a paper has no text of its own (PA-14.19).

**PA-5.8 List summary (binding, new).** `GET /papers?include=summary` adds `summary` to every item: `{ sheets: { total, noOperation }, propagation: { status, pending, processing, failed, done, dismissed } }`. `propagation` is the PA-10.2 summary without `failures[]`. Computed with one grouped query per source, not per paper. Without `include=summary` an item is still exactly `{ paper, workflow }` (PA-5.3). Any other `include` value is 400.

**PA-5.9 Progress (binding, new).** `GET /papers/:paperId/progress` (EMPLOYEE, read-only; 404 if missing). Response `{ paperId, status, totals, sheets[] }`. Each sheet, in id order: `sheetId`, `groupId`, `groupName`, `deliverySession`, `groupActive`, `noOperation`, `orderLines` (count of order lines) and four timestamps (or `null`): `orderItemsSavedAt`, `morningEntrySavedAt`, `clientTraysSavedAt`, `collectionsSavedAt`. `totals`: `sheets`, `noOperation`, `withOrderLines`, `orderItemsSaved`, `morningEntrySaved`, `clientTraysSaved`, `collectionsSaved` (counts of sheets). Paper only reports what the sheet rows already record, written by the owning modules (`order_sheet.order_items_updated_at`, `order_morning_entry_saved_at`, `client_trays_updated_at`, `collections_updated_at`); it does not decide what "complete" means (the readiness checks do), and it carries no money amounts.

**PA-5.10 `blockedBy` (binding, new).** The paper view (PA-11.7) carries `blockedBy`: the PA-8.2 / PA-8.4 message that would make finalize refuse because of the PREVIOUS paper (not finalized, or its propagation FAILED), or `null`. It is computed only when finalize is the next action (MORNING_SUBMITTED or REOPENED); for any other status it is `null`. Advisory, like the workflow flags (PA-13.2): finalize rechecks.

**PA-5.11 Stuck papers (binding, new).** `GET /papers/stuck?days=` (EMPLOYEE). `days` is an integer 0 to 3650 (default 0). Returns up to 100 papers that are not FINALIZED (REOPENED included) whose sale date is more than `days` days before today (IST), oldest first, as `[{ paper, workflow, daysOverdue, blockedBy }]` (`blockedBy` as PA-5.10). A bad `days` is 400.
---

## 6. Night Submit (`POST /papers/:paperId/submit-night`)

No body. Meaning: "tonight's ordering is complete, lock it." After this, ordered quantities are permanently locked (OD-2.2).

**PA-6.1 Order of checks inside the transaction:** paper exists (404) -> status is DRAFT (409) -> readiness checks (400) -> transition is legal -> status NIGHT_SUBMITTED, `night_entry_submitted_at` stamped, audit entry written.

**PA-6.2 Readiness checks (binding).** Paper asks:

1. **Orders**, for every sheet that is not exempt (PA-6.5, PA-17.2): at least one order line with ordered quantity above 0 (OD-13.1). Blank cells and zeros do not count.
2. **Collections**, for every sheet: no negative stored night amount (CD-10.1).
3. **Vehicle Allocation**, NIGHT session: coverage and data integrity (VA-8).

**PA-6.3 No client-tray ledger check at night submit (binding).** A sheet is NOT required to have a client-tray ledger line. A ledger line exists only if an order line resolves to a tray type and the summed quantity rounds to at least one tray (CT-6.4, CT-7.1); a sheet that orders only non-tray products, or only a fraction of a crate in total, has no ledger line and must still be submittable. **This supersedes CT-12.1, which has been amended (PA-14.3 resolved).**

**PA-6.4 All problems are reported together (binding).** Every readiness check is read-only, so a failing check does not stop the next one. A failure returns 400 `{ message: "Night submission is not ready", details[] }` listing every failing check across all sheets and modules. Nothing is changed (all-or-nothing). Messages that belong to one sheet name that sheet. Duplicate lines are listed once. Same shape as VA-8.1, PD-54 and CS-12.1. A database or programming error is NOT collected: it fails the request immediately.

**PA-6.5 Exempt sheets at night submit (binding, changed).** The Orders check (PA-6.2 item 1) is skipped for a sheet that is (a) marked no-operation (PA-17), whether or not it has order lines (a route whose lines were all zeroed is the PA-14.5 case), or (b) of a deactivated group AND has no order line at all. A sheet of an inactive group that DOES have order lines is checked like any other, so recorded data is never left unchecked. An ACTIVE group's unmarked empty sheet still blocks (OD-6.15). The Collections check still runs for every sheet.

---

## 7. Morning Submit (`POST /papers/:paperId/submit-morning`)

No body. Meaning: "delivery and completion work is done; ready for admin sign-off."

**PA-7.1 Order of checks:** paper exists (404) -> status is MORNING_SUBMITTED, FINALIZED or REOPENED (409 `Morning entries were already submitted (paper is X)`) -> status is not NIGHT_SUBMITTED, e.g. DRAFT (400 `Cannot transition from DRAFT to MORNING_SUBMITTED`) -> completion checks (400) -> status MORNING_SUBMITTED, `morning_entry_submitted_at` stamped, audit entry written.

**PA-7.2 Completion checks (binding).** Paper asks, in this order:

1. **Orders**, for every sheet that is not exempt (PA-7.5, PA-17.3): the sheet has at least one line, and every line has a delivered quantity (OD-13.2, OD-13.3); no negative delivered quantity (OD-13.4).
2. **Collections**, for every sheet: no negative stored morning amount (CD-10.1).
3. **Vehicle Allocation**, MORNING session (VA-8).
4. **Purchase**: every allocation has a saved purchase decision; no stale or orphaned entries; zero-allocation sign-off where required (PD-54).
5. **Dairy Trays**: header exists, balances valid (DT-12.1).
6. **Distributor Transfer**: a transfer rule exists for every supplier and owner pair that needs one. Every pair without a rule is reported as its own detail, not only the first (PA-7.4).
7. **Cash Settlement**: every route reconciles within the tolerance and deposits do not exceed available cash (CS-12.2, CS-12.3).

**PA-7.3** Delivered quantity 0, over-delivery and the 150% warning are defined by Orders (OD-7.4, OD-7.5), not by Paper.

**PA-7.4 All problems are reported together (binding).** As PA-6.4, with `message: "Morning submission is not ready"`. This includes every missing transfer rule: with one missing pair the detail is `Transfer rule not found for supplier X and owner Y`; with several, each pair is a detail of its own. When the paper has no allocation and no zero-allocation sign-off, the 400 body also carries `requiredActions: ["SIGN_OFF_ZERO_ALLOCATION"]` (PA-19.5), so the screen does not have to parse the message text. `requiredActions` is `[]` otherwise.

**PA-7.5 Exempt sheets at morning submit (binding, changed).** The Orders checks (item 1 above) are skipped for a sheet that has NO order line at all AND is either marked no-operation (PA-17) or belongs to a deactivated group. A marked sheet that HAS lines (for example one created by a morning save, OD-7.6) is validated like any other. Collections checks still run for every sheet.

---

## 8. Finalize (`POST /papers/:paperId/finalize`) - ADMIN only

No body. Meaning: "the day is financially closed."

**PA-8.1 Order of checks:** paper exists (404) -> already FINALIZED (409 `Paper is already FINALIZED`) -> status is not MORNING_SUBMITTED or REOPENED (400 `Cannot transition from X to FINALIZED`) -> previous paper rule (PA-8.2, PA-8.4) -> readiness checks (400) -> transition -> propagation (PA-8.7) -> status FINALIZED, `finalized_at` stamped, audit entry written.

**PA-8.2 Sequential finalization (binding).** The nearest paper with an EARLIER sale date must be FINALIZED, otherwise 409 `Cannot finalize: the previous paper (YYYY-MM-DD) is X. Finalize it first.` The nearest existing paper is used, so a missing date does not matter. This applies to re-finalizing a REOPENED paper too. The first paper ever has no predecessor and passes. Reason: tray balances and cash flow from day to day, so days must close in order. Only the nearest EARLIER paper is checked; papers after it are not (PA-4.10).

**PA-8.3 Re-finalizing a REOPENED paper re-runs the completion checks, except two gates (binding, changed).** A REOPENED paper can have delivered quantities, tray returns, purchases and collections edited, so "it passed once" says nothing about its current state. The completion checks of PA-7.2 run again EXCEPT:

- **Vehicle Allocation (item 3):** allocations are locked while REOPENED (VA-2.4, VA-7.7), so a failure could not be corrected. Purchase keeps its own stale and orphan gate against the allocation (PD-37, PD-68).
- **Cash Settlement (item 7), including CS-12.5:** a reopen correction can change a client's cash, and therefore a route's net cash, but cannot change the cash that was physically counted and deposited, and direct collections and bank deposits stay frozen (CS-2.4). A route can therefore legitimately not match its counted denominations, and the deposit checks could fail with no way to fix them. Blocking on this would make the paper impossible to re-finalize and, through PA-8.2, would block every later day. These checks become warnings instead (PA-8.9).
  Every other check of PA-7.2 still runs and still blocks.

**PA-8.4 A failed propagation on the previous paper blocks (binding).** If the previous paper has any `FAILED` outbox row, finalize is refused with 409 `Cannot finalize: background tray propagation for the previous paper (YYYY-MM-DD) has failed. An administrator must retry it (or dismiss it with a reason) first.` Only FAILED blocks. `PENDING`, `PROCESSING` and `DISMISSED` do not, because every Orders, Purchase and tray save already recalculates its own ledger synchronously (CT-10.1, DT-10.1) and propagation is the safety net for later days. A FAILED row stops blocking once an admin retries it successfully (PA-10.4), dismisses it (PA-10.6), or a newer job of the same kind for that paper completes (PA-10.7). Only the previous paper is checked; an older failure stays visible in the problems list (PA-10.3) but blocks nothing.

**PA-8.5 The response reports propagation and warnings (binding).** Finalize returns the paper view (PA-11.7) and `warnings[]` (PA-8.9, empty when none). Immediately after finalize `propagation` will normally read `IN_PROGRESS`; that is the true state (PA-2.5).

**PA-8.6 Finalize checks (binding).**

1. For a REOPENED paper: the completion checks of PA-8.3.
2. For a MORNING_SUBMITTED paper: the distributor transfer rule check (PA-8.11), every missing pair reported. Nothing else needs re-checking, because nothing can have changed since the morning submit.
3. **Collections**, for every sheet: no negative stored admin amount (CD-10.1).
   All problems are reported together as 400 `{ message: "Finalization is not ready", details[] }` (same rule as PA-6.4). The same exemptions as PA-7.5 apply to the REOPENED re-check. The previous-paper rules of PA-8.2 and PA-8.4 are 409 and are raised before the checks.

**PA-8.7 What finalize triggers, in the same transaction (binding).** In this order:

1. **Client trays forward:** an outbox row. The worker later recalculates this paper's sheets and refreshes the opening and closing balances of every later sheet of each group (CT-10.5).
2. **Distributor transfer:** done immediately. Delivered quantities supplied by one distributor to a client owned by another are summed, validated against the transfer rules and stored, replacing the paper's previous transfer records (PA-8.8).
3. **Dairy trays forward:** an outbox row, same idea (DT-10.4).
   If any step fails, the whole finalize is rolled back and the paper keeps its old status.

**PA-8.8** The distributor-transfer step is the only synchronous propagation. Its work grows with the number of delivered lines on the paper, and it is why submit and finalize have their own time limit (PA-11.3).

**PA-8.9 Cash Settlement on re-finalize is a warning (binding, new).** When a REOPENED paper is re-finalized, Paper computes the same route-mismatch and deposit findings Cash Settlement reports in its `submission` block (CS-4.4) and returns them in `warnings[]`, each prefixed `Cash settlement: `. They never block. They are written into the finalize audit entry (PA-20.2), so the difference an admin finalized through is on record. Cash Settlement's own screen keeps showing `summary.reconciliationDifference` (CS-3.6). The CS-12.5 gate is no longer called by Paper (see the amendment in the Cash Settlement file).

**PA-8.10 `finalized_at` is overwritten on re-finalize** (see PA-2.6). The first finalize time is in the audit log.

**PA-8.11 Distributor Transfer as seen by Paper (documented, no separate decision file exists).**

- The finalize step builds the paper's transfer records from delivered quantities (PA-8.7) and needs a transfer rule for every supplier and owner pair. A missing rule is reported as a readiness problem at morning submit, at finalize of a MORNING_SUBMITTED paper and at re-finalize, together with every other problem; every missing pair is listed.
- `GET /distributor-transfer/:paperId` is a live read. `POST /distributor-transfer/:paperId/generate` is allowed only while the paper is REOPENED and uses `order_paper.updated_at` as its concurrency token.It answers HTTP 200 like every other write (L-1).
- The paper's status changes, revert, reopen and finalize all advance `order_paper.updated_at`, which Cash Settlement (CS-10.2) and Distributor Transfer also use as their token. A Collections save that creates a positive `cash_collection` or changes a stored one advances it too (CD-7.2); Collections saves that change only office cash, cheque, online or bank deposit do not. A Paper action or such a Collections save therefore makes an open Cash Settlement or Distributor Transfer screen stale on its next save (409), and the reverse. This is intended and the reason Paper needs no token of its own (PA-11.2). Marking a sheet no-operation does NOT advance it.

---

## 9. Reopen (`POST /papers/:paperId/reopen`) - ADMIN only

Body: `{ reason }`.

**PA-9.1 Reason (binding).** Required, a string, trimmed before validation, non-empty after trimming, at most 1000 characters. `""`, whitespace only, a number, a missing field or an unknown extra field are rejected (400).

**PA-9.2 Order of checks:** paper exists (404) -> already REOPENED (409 `Paper is already REOPENED`) -> status is not FINALIZED (400 `Cannot transition from X to REOPENED`) -> status REOPENED, `reopened_at` = now, `reopen_reason` = the reason, audit entry written with the same reason.

**PA-9.3 Reopen only unlocks (binding).** It runs no readiness check, has no chronological rule (an older paper can be reopened while newer ones are finalized) and does not undo earlier propagation. Corrections made while REOPENED trigger their own recalculation in the modules that own the data (OD-6.13, CT-5.10, CT-10.2, DT-5.10, DT-10.2), each of which refuses a correction that would leave a later day inconsistent (CT-6.6, DT-6.5). Re-finalizing then requires the previous paper to be finalized (PA-8.2). **Reopen and finalize are allowed whatever the paper's propagation state** (`IN_PROGRESS` or `FAILED` included): propagation reads the latest data when it runs, and a pending job of the same kind is reused instead of duplicated (PA-10.8).

**PA-9.4 The response reports propagation (binding).**Reopen returns the paper view (PA-11.7), which carries `propagation`.

**PA-9.5 What reopen allows** is decided by the other modules (PA-2.4). Ordered quantities, vehicle allocations, direct collections and bank deposits stay locked.

---

## 10. Propagation (background work)

**PA-10.1 Why it exists.** A changed tray balance can ripple through many later days. Doing all of it inside the finalize click would be slow and fragile. Finalize therefore stores a note (outbox row) in the same transaction as the status change, so it cannot be lost. A relay hands pending notes to a queue every 5 seconds; a worker processes them in chunks of 20 sheets or papers, retries transient failures up to 5 times with backoff, and fails business-rule failures at once (CT-10.6, DT-10.5).

**PA-10.2 `GET /papers/:paperId/propagation` (EMPLOYEE).** 404 if the paper is missing, otherwise `{ status, pending, processing, failed, done, dismissed, failures[] }`. `status` is `FAILED` if any row failed, otherwise `IN_PROGRESS` if any is pending or processing, otherwise `COMPLETE`. Counts include every row ever created for the paper. A FAILED row stays visible until it is retried, dismissed or superseded (PA-10.7). `failures[]` carries each failed row's id, type, attempts, `last_error` and time. A DISMISSED row is counted in `dismissed` and does not affect `status`. `last_error` is returned to ADMIN only; for an EMPLOYEE it is `null` (PA-10.10).

**PA-10.3 `GET /papers/propagation/problems` (ADMIN).** Up to 200 rows across all papers that are `FAILED`, or `PENDING` / `PROCESSING` and untouched for more than 10 minutes. Oldest first, paged with `limit` and `afterId` (PA-10.12). A row being worked on keeps itself fresh, and a row stuck in PROCESSING for 2 minutes is re-queued by the relay (CT-10.6), so only rows that really stopped moving appear. DISMISSED rows do not appear.

**PA-10.4 `POST /papers/:paperId/propagation/retry` (ADMIN).** Sets every FAILED row of that paper back to PENDING with attempts reset to 0 and `last_error` cleared, and returns `{ requeued: n }` (0 means nothing had failed). It does not fix the cause: if the underlying conflict (for example a return above its balance) still exists, the job fails again with the same detail. Retrying a failure that cannot succeed is harmless. Audited when n > 0 (PA-20).

**PA-10.5** The route `propagation/problems` is declared before `:paperId`, so it is not read as a paper id.

**PA-10.6 `POST /papers/:paperId/propagation/dismiss` (ADMIN, new).** Body `{ reason }` (trimmed, mandatory, at most 1000 characters). Every FAILED row of that paper becomes `DISMISSED` and and the response is `{ dismissed: n, propagation }`. Dismissed rows stay in the table with their error, are never retried, never appear in the problems list and never block finalize (PA-8.4). Dismissing does NOT repair the tray balances of later days. It is a deliberate decision, for a failure that cannot or need not be fixed, that the admin accepts those balances as they are, or will rebuild them through the range recalculation (CT-11.1, DT-11.1). It is audited with the reason and every dismissed row's id, type and error (PA-20.2).

**PA-10.7 A completed newer job supersedes older failures (binding, new in revision 2).** When an outbox row reaches `DONE`, every older `FAILED` row of the same paper, the same type and the same resume point becomes `DISMISSED` automatically. Reason: a failure that a later run of the same work already repaired must not keep the paper in `FAILED` or block the next paper's finalize (PA-8.4). The rows are kept with their error. This is done by the system, not by an admin, so it writes no audit entry; it shows in the `dismissed` count.

**PA-10.8 Retry and dismiss are not gated by paper status (binding, new in revision 2).** They act on whatever FAILED rows the paper has (only 404 if the paper is missing). `enqueue` never creates a second PENDING row for the same paper, type and resume point; the existing one will read the latest data when it runs.

**PA-10.9 Problems list shows the paper (binding, new).** Each row of `GET /papers/propagation/problems` also carries `paper: { id, sale_date, status }`, or `null` if the paper no longer exists (the outbox has no relation to the paper table). Every existing field and the selection rules of PA-10.3 are unchanged.

**PA-10.10 Error text is admin-only (binding, new).** Wherever a propagation summary is returned (`GET /papers/:paperId/propagation` and the `propagation` of every paper view), `failures[].last_error` is `null` unless the caller is ADMIN. The raw text can name clients, tray counts and infrastructure. `GET /papers/propagation/problems` is already admin-only.

**PA-10.11 Per-row retry and dismiss (binding, new).** `POST /papers/propagation/:outboxId/retry` and `.../dismiss` (ADMIN; dismiss body `{ reason }` as PA-10.6) act on ONE row, and only on a "problem row" as PA-10.3 defines it (FAILED, or PENDING / PROCESSING untouched for more than 10 minutes). 404 `Propagation row not found` for a missing id; 409 `This propagation row is not failed or stuck, ...` for any other row. Retry sets the row to PENDING, attempts 0, `last_error` cleared. Dismiss sets DISMISSED. Both return `{ requeued: 1 | dismissed: 1, propagation }` (summary of the row's paper) and write one audit entry (`PROPAGATION_RETRIED` / `PROPAGATION_DISMISSED`, `details.scope: "ROW"`, `outboxId`, `type`, `lastError`) in the same transaction. A row whose paper no longer exists can still be acted on; it has no paper to audit against, so no entry is written. The paper-wide actions (PA-10.4, PA-10.6) are unchanged and still touch FAILED rows only.

**PA-10.12 Problems paging (binding, new).** `limit` (omitted or 0: 200; above 200: 200; negative: 1) and `afterId` (positive integer, rows with a larger id; the id of the last row received). A page shorter than `limit` is the last one. The answer stays a plain array.

**PA-10.13 Problems export (binding, new).** `GET /papers/propagation/problems/export` (ADMIN, 10 per minute) returns the same rows (same `limit` / `afterId`) as CSV (`text/csv`, attachment `propagation-problems.csv`): id, paper_id, sale_date, paper_status, type, status, attempts, last_error, updated_at. CSV only; there is no PDF.
---

## 11. Transactions, Concurrency and Errors

**PA-11.1 Atomic (binding).** Generate, submit-night, submit-morning, finalize, reopen, revert, mark no-operation, sheet sync, void and the audit entry of each run as one serializable transaction. If anything fails, nothing is saved. The readiness checks and the status change see the same snapshot, so nobody can edit data between "validated" and "submitted". The propagation retry and dismiss run in a plain transaction together with their audit entry.

**PA-11.2 No concurrency token on Paper actions (binding).** Unlike Orders, Collections and the others, Paper endpoints take no `expectedUpdatedAt`. Double clicks and simultaneous users are resolved by the status check plus the serializable transaction: the loser gets 409 (`... already ...`) or the generic conflict message. Paper actions still advance `order_paper.updated_at`, which other modules use as their token (PA-8.11).

**PA-11.3 Time limits (binding, accepted values).**

- Generate, reopen, revert and mark no-operation use the shared limit (`TRANSACTION_CONFIG.TIMEOUT_MS`, 10 s).
- Submit-night, submit-morning and finalize use `PAPER_TRANSACTION_TIMEOUT_MS` (30 s), because they run every other module's checks and finalize also rebuilds distributor transfers. The value is accepted as the current one and still has to be measured before go-live (PA-14.1). Readiness uses the same limit.
- A Paper write transaction that still exceeds its limit saved nothing and returns 409 `The request took too long and nothing was saved. Please retry.` instead of a generic 500. This now applies to every Paper write, not only the three heavy ones.

**PA-11.4 Retries.** On a database serialization conflict the system makes at most 3 total attempts (waits 100 ms, then 200 ms), then returns 409 `Your request conflicted with another update and could not be completed. Please retry.` (same as OD-6.2, VA-5.2).

**PA-11.5 Error body.** `{ statusCode, message, requestId, ... }`. Several-problem errors add `details[]`. Unexpected errors are masked as `Internal server error`. Database errors are translated: unique violation 409, foreign-key violation 409, record not found 404. The request id is also in the `x-request-id` header and the server log.

**PA-11.6 Bodyless endpoints** (submit-night, submit-morning, propagation retry, sheet sync) ignore any body that is sent. Endpoints with a declared body, now including finalize (PA-11.8), reject unknown fields.

**PA-11.7 One answer shape (binding, new).** Every Paper read of a single paper and every write that returns a paper answers with the same paper view: `{ paper (with sheets), workflow, propagation, blockedBy }`. This covers `current`, by-date, by-id, generate (plus `created`), submit-night, submit-morning, finalize (plus `warnings`), reopen, revert-morning, no-operation and sheet sync (plus `sheetsAdded`). The view is read after the action commits. The list (PA-5.3) keeps `{ paper, workflow }` per item. The older flat shape (`paper` fields at the top level, `workflow` beside them) is gone.

**PA-11.8 Expected status (binding, new).** Finalize (body `{ expectedStatus? }`) and reopen (body `{ reason, expectedStatus? }`) accept the status the screen last saw, one of the five statuses (else 400). If the paper's status is different, the answer is 409 `The paper is no longer X (it is Y). Reload and try again.`, checked right after the paper is found and before every other check. Omitted: no check. Paper still has no `expectedUpdatedAt` token (PA-11.2).

**PA-11.9 Retry-After (binding, new).** The two "nothing was saved, retry" 409s of PA-11.3 and PA-11.4 carry `Retry-After: 1`, and `Retry-After` and `x-request-id` are exposed to browser scripts (CORS).

---

## 12. HTTP Status Conventions

| Situation                                                                                                                                                                                                                                                                                                                                                                                                              | Status    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Successful write (every Paper POST and PUT, including generate) and every successful read                                                                                                                                                                                                                                                                                                                              | 200       |
| Unknown or repeated query parameter, a number that is not an integer or is out of range (PA-5.4), invalid id, invalid date format, future date, bad paging value, invalid or missing reason, backfill without reason or older than the window, no active groups, wrong stage for a transition or for revert / mark no-operation, sheet not in the paper, readiness check failed, void or sheet sync at the wrong stage | 400       |
| Paper or propagation row not found (an empty paper list is 200, PA-5.3)                                                                                                                                                                                                                                                                                                                                                | 404       |
| Already submitted / finalized / reopened, expected status no longer matches (PA-11.8), void of a paper that holds data (PA-21), per-row propagation action on a row that is not a problem row (PA-10.11), previous paper not finalized, previous paper propagation failed, serialization retry exhausted, transaction timed out                                                                                        | 409       |
| Not authenticated / lacks role, backfill by a non-admin                                                                                                                                                                                                                                                                                                                                                                | 401 / 403 |
| Throttled                                                                                                                                                                                                                                                                                                                                                                                                              | 429       |

---

## 13. The Workflow Block

**PA-13.1 Values (binding):**

| Status            | activeExecutionSession | canSubmitNight | canSubmitMorning | canFinalize | canReopen | canRevertMorning | canMarkNoOperation |
| ----------------- | ---------------------- | -------------- | ---------------- | ----------- | --------- | ---------------- | ------------------ |
| DRAFT             | NIGHT                  | yes            | no               | no          | no        | no               | yes                |
| NIGHT_SUBMITTED   | MORNING                | no             | yes              | no          | no        | no               | no                 |
| MORNING_SUBMITTED | none                   | no             | no               | yes         | no        | yes              | no                 |
| FINALIZED         | none                   | no             | no               | no          | yes       | no               | no                 |
| REOPENED          | none                   | no             | no               | yes         | no        | no               | no                 |

`activeExecutionSession` names the session whose submission comes next. It does not say which Vehicle Allocation sessions are editable: both are editable in DRAFT (VA-2.1), and the Vehicle Allocation workflow block is the source for that.

**PA-13.2 Flags are advisory (binding).** They say whether an action is allowed at this STATUS. They do not say the readiness checks would pass (use PA-19), and another user can change the status after they are returned. Every endpoint rechecks status and readiness inside its own transaction, and the frontend must handle 409. The flags are never masked by which paper it is (PA-5.1).

---

## 14. Open Items and Resolved Items

**Still open**

| ID       | Item                                                                                                                                                                                                                                                                            | Current behavior                                                                |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| PA-14.1  | `PAPER_TRANSACTION_TIMEOUT_MS` (30 s) is accepted as the current value but was not measured against the largest real paper, in particular a REOPENED re-finalize. The app has not been deployed, so there is no production load data on serialization conflicts either.         | One constant in `paper.constants.ts`. Measure before go-live.                   |
| PA-14.10 | `MAX_BACKDATE_DAYS` (31) is accepted as the current value; the business may still change it.                                                                                                                                                                                    | One constant in `paper.constants.ts`.                                           |
| PA-14.11 | Backfill into a period whose later papers are already FINALIZED (PA-4.10) is implemented on the existing propagation machinery but has not been exercised on real data.                                                                                                         | Failures show as FAILED rows and can be retried or dismissed.                   |
| PA-14.12 | A no-operation sheet is not blocked from receiving orders in Orders (Orders is outside Paper). The flag only removes the "must have an order" requirement.                                                                                                                      | PA-17.4.                                                                        |
| PA-14.13 | Paper does not stop an employee from running a day's actions on the "wrong" business day (the submit endpoints accept any paper id).                                                                                                                                            | Advisory flags only (PA-13.2).                                                  |
| PA-14.19 | There is no free-text search on the paper list: a paper has no text of its own except `reopen_reason`. The date range and status filter (PA-5.7) cover finding a day.                                                                                                           | Decide whether searching `reopen_reason` or the audit `reason` is wanted.       |
| PA-14.20 | Void (PA-21) is limited to an empty DRAFT paper. Only order lines, collection rows and vehicle allocations are checked; other data a DRAFT paper might hold (for example purchases, tray rows) is deleted with it by the database cascades. Business owner to confirm the rule. | As implemented.                                                                 |
| PA-14.21 | The `Retry-After` header (PA-11.9) is matched on the two documented message texts. Exports are CSV only.                                                                                                                                                                        | As implemented.                                                                 |
| PA-14.22 | FLAGGED (revision 5). The no-operation audit entry (PA-17.5, PA-20.1) cannot tell a mark from an unmark: from and to status are both DRAFT and `details` holds only `sheetIds` and `routes`. The earlier text promised `noOperation` and a count.                               | As implemented; decide whether to add `noOperation` and `changed` to `details`. |
| PA-14.23 | FLAGGED (revision 5). The audit export (PA-20.9) and the problems export (PA-10.13) stop silently at 500 / 200 rows with nothing in the file saying it was cut.                                                                                                                 | As implemented; page with `beforeId` / `afterId`, or add a marker.              |
| PA-14.24 | FLAGGED (revision 5). Void (PA-21) counts order lines, collection rows and allocations only. Product selections (`order_sheet_product`) and no-operation marks are deleted without warning.                                                                                     | As implemented.                                                                 |
| PA-14.25 | FLAGGED (revision 5). The `Retry-After` match (PA-14.21) compares message text, and the P2028 mapping in `all-exceptions.filter.ts` repeats the timeout sentence as a literal instead of using the shared constant; a wording change in one place silently drops the header.    | As implemented.                                                                 |
| PA-14.26 | FLAGGED (revision 5). Route names in Paper views, readiness `route` and progress are the LIVE group name; only the sheet's `group_name` is frozen (HI-1). HI-1 lists the day report and cash settlement only.                                                                   | As implemented; confirm whether Paper screens must show the frozen name.        |

**Resolved**

| ID       | Resolution                                                                                                                                                                                    | Where                   |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| PA-14.2  | The timeout-to-409 mapping covers every Paper write.                                                                                                                                          | PA-11.3                 |
| PA-14.3  | CT-12.1 amended: night submit needs no tray ledger line.                                                                                                                                      | PA-6.3                  |
| PA-14.4  | PA-8.3 and PA-8.4 approved in this version, with the changes recorded above.                                                                                                                  | PA-8.3, PA-8.4, PA-10.6 |
| PA-14.5  | A route with no business, including one with only zeroed lines, is marked no-operation.                                                                                                       | PA-17                   |
| PA-14.6  | FINALIZED is defined as financially closed, with later days' tray balances refreshed in the background.                                                                                       | PA-2.5, PA-8.5          |
| PA-14.7  | An audit trail IS added to Paper (supersedes the earlier "none").                                                                                                                             | PA-2.6, Section 20      |
| PA-14.8  | A paper cannot be generated for a future date. Past dates are a controlled admin backfill.                                                                                                    | PA-4.1, PA-4.8          |
| PA-14.9  | Reopen has no chronological rule and does not undo propagation.                                                                                                                               | PA-9.3                  |
| PA-14.14 | An error found after morning submit and before finalize can be corrected by an admin revert.                                                                                                  | PA-18                   |
| PA-14.15 | A paper created by mistake can be voided by an admin while it is an empty DRAFT.                                                                                                              | PA-21                   |
| PA-14.16 | The server decides "today" at each request. A screen open across IST midnight keeps showing the old day until it reloads or runs any action (every status action refreshes `current`, PA-16). | PA-5.1, PA-16           |
| PA-14.17 | A stale FAILED row no longer blocks once a newer job of the same kind completed.                                                                                                              | PA-10.7                 |
| PA-14.18 | Retry and dismiss are not gated by paper status; reopen and finalize are allowed in any propagation state.                                                                                    | PA-10.8, PA-9.3         |

---

## 15. Change Log

**Revision 5 (alignment of this file with the implementation; no behaviour changed)**

| ID                   | Type                | Summary                                                                                  |
| -------------------- | ------------------- | ---------------------------------------------------------------------------------------- |
| PA-4.8               | Doc follows code    | The role is the database role of the authenticated user, not the token claim (closes M5) |
| PA-11.1              | Doc follows code    | Sheet sync and void are serializable transactions too                                    |
| PA-12                | Doc fix             | Malformed 400 row and the unclear 404 parenthetical repaired                             |
| PA-17.5, PA-20.1     | Doc follows code    | No-operation audit holds `sheetIds` and `routes` only (flag PA-14.22)                    |
| PA-20.1              | Doc follows schema  | A user with audit rows cannot be deleted (HI-5); the "user_id becomes null" rule is gone |
| PA-20.9              | Doc follows code    | Tab and carriage return also trigger the CSV formula prefix                              |
| PA-14.22 to PA-14.26 | New (open, flagged) | Suspicious points found while aligning; see the table above                              |

**Revision 4 (completeness review: new endpoints, endpoint fixes, additions)**

| ID                                       | Type                 | Summary                                                                                          |
| ---------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------ |
| PA-21, PA-14.15                          | New (code)           | Void an empty DRAFT paper; `paper_void_log`; `GET /papers/voided`                                |
| PA-10.11                                 | New (code)           | Retry / dismiss one propagation row                                                              |
| PA-20.8, PA-20.6, PA-20.7                | New / changed (code) | Cross-paper audit log; `dateFrom` / `dateTo`; entries carry `order_paper`                        |
| PA-4.11                                  | New (code)           | Explicit sheet sync endpoint                                                                     |
| PA-5.2                                   | Changed (code)       | Lookup moved to `GET /papers/by-date/:date`; `GET /papers` is list-only                          |
| PA-5.4, PA-5.7                           | Changed (code)       | Unknown and repeated query parameters are 400; integer bounds; empty value = omitted (closes M9) |
| PA-11.7, PA-4.7, PA-8.5, PA-9.4, PA-18.2 | Changed (code)       | One response shape for all reads and writes; `created` on generate                               |
| PA-10.4, PA-10.6                         | Changed (code)       | Retry and dismiss return the new `propagation`                                                   |
| PA-10.10                                 | New (code)           | `last_error` only for ADMIN                                                                      |
| PA-10.12                                 | New (code)           | Problems list paged with `limit` / `afterId`                                                     |
| PA-17.5, PA-20.1                         | Changed (code)       | No-operation is PUT; audit lists only the sheets that changed                                    |
| PA-5.10, PA-5.11                         | New (code)           | `blockedBy`; stuck papers list                                                                   |
| PA-11.8                                  | New (code)           | Optional `expectedStatus` on finalize and reopen (finalize now declares a body, PA-11.6)         |
| PA-11.9                                  | New (code)           | `Retry-After` on retryable 409s                                                                  |
| PA-10.13, PA-20.9                        | New (code)           | CSV exports of audit and propagation problems (no PDF)                                           |
| PA-14.20, PA-14.21                       | New (open)           | Void rule to confirm; Retry-After text match, CSV only                                           |

**Revision 4, frontend alignment.** No new decision IDs. PA-16 items 17 to 20 describe the screens that use the revision 4 endpoints. `PaperContext` now applies the paper view of every write (PA-11.7) instead of refetching, sends `expectedStatus` on finalize and reopen (PA-11.8), and exposes `selectedPaperBlockedBy` (PA-5.10), `syncSheets` (PA-4.11) and `voidPaper` (PA-21)

**Revision 3 (backend support for the new Paper screen; all additive)**

| ID                | Type           | Summary                                                               |
| ----------------- | -------------- | --------------------------------------------------------------------- |
| PA-5.7            | New (code)     | List filters `status`, `dateFrom`, `dateTo` and sort `order`          |
| PA-5.8            | New (code)     | `?include=summary`: sheet counts and propagation status per list item |
| PA-5.9            | New (code)     | `GET /papers/:paperId/progress`                                       |
| PA-10.9           | New (code)     | Propagation problems rows carry `paper`                               |
| PA-19.2 / PA-19.6 | Changed (code) | Readiness gains `problemItems[]` aligned with `problems[]`            |
| PA-20.3 / PA-20.6 | Changed (code) | Audit read gains `action`, `userId`, `limit`, `beforeId`              |
| PA-1.1            | Changed        | Progress endpoint added to the role table                             |
| PA-14.15          | Still open     | Void paper not built; questions recorded                              |
| PA-14.19          | New (open)     | No text search on the list                                            |

**Revision 2 (decisions after the behavioral specification discovery)**

| ID                                    | Type                         | Summary                                                                                                                                               |
| ------------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| PA-7.2.6 / PA-7.4 / PA-8.6 / PA-8.11  | Changed (code)               | Every supplier and owner pair without a transfer rule is reported, not only the first                                                                 |
| PA-4.3 / PA-4.4 / PA-20.1             | Changed (code)               | Adding sheets to a DRAFT paper on re-generate is audited as `GENERATED` with `existingPaper: true`                                                    |
| PA-4.7 / PA-12                        | Changed (code)               | Every Paper POST answers HTTP 200 (was 201)                                                                                                           |
| PA-10.4                               | Changed (code)               | Retry clears `last_error`                                                                                                                             |
| PA-10.7 / PA-8.4 / PA-10.2            | New (code)                   | A completed newer job supersedes older FAILED rows of the same paper, type and resume point                                                           |
| PA-10.8 / PA-9.3                      | New                          | Retry and dismiss are not gated by status; reopen and finalize allowed in any propagation state                                                       |
| PA-5.2 / PA-5.3 / PA-12               | Changed (doc follows code)   | Paging parameters are still validated with `date`; an empty list is 200, not 404                                                                      |
| PA-6.5 / PA-17.2 / PA-17.4            | Clarified (doc follows code) | At night a marked sheet is exempt whether or not it has lines; at morning only when it has none. This removes the conflict between PA-6.5 and PA-17.4 |
| PA-1.2 / PA-1.3                       | Clarified                    | Throttle counter is per endpoint and per user; read access unchanged                                                                                  |
| PA-3.5                                | Clarified                    | `NO_PAPERS_FOUND` is unused too                                                                                                                       |
| PA-11.3 / PA-4.9 / PA-14.1 / PA-14.10 | Confirmed                    | 30 s and 31 days accepted as current values, measurement still pending                                                                                |
| PA-14.15                              | Decided                      | Void-paper action not built now; design recorded                                                                                                      |
| PA-14.16 to PA-14.18                  | New (resolved)               | Midnight rollover, stale FAILED rows, status gating                                                                                                   |
| PA-16                                 | Changed                      | The screen reloads on any 409 and refreshes `current` after every status action                                                                       |
| PA-19.4                               | Clarified                    | Readiness collectors must never write (standing rule)                                                                                                 |

**Previous version**

| ID                                                                | Type          | Summary                                                                                                                                                                               |
| ----------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PA-18                                                             | New           | Admin can revert MORNING_SUBMITTED to NIGHT_SUBMITTED with a reason                                                                                                                   |
| PA-8.3 / PA-8.9                                                   | Changed       | Re-finalizing a REOPENED paper no longer runs the Vehicle Allocation or Cash Settlement gates; cash findings are returned as warnings and audited                                     |
| PA-17                                                             | New           | Routes with no business are marked no-operation in DRAFT and exempt from the empty-sheet checks                                                                                       |
| PA-6.5 / PA-7.5                                                   | Changed       | Exemption rules written in terms of PA-17 and the deactivated-group rule                                                                                                              |
| PA-4.1 / PA-4.8 to PA-4.10                                        | Changed / New | Past papers can be generated by an admin with a reason, within a window; future dates rejected                                                                                        |
| PA-5.1                                                            | Changed       | `GET /papers/today` and its `TODAY` / `LATEST` answer replaced by `GET /papers/current` with `delivery` and `ordering`                                                                |
| PA-19                                                             | New           | `GET /papers/:paperId/readiness`                                                                                                                                                      |
| PA-20                                                             | New           | Audit log for every Paper action                                                                                                                                                      |
| PA-10.6 / PA-8.4                                                  | New / Changed | Admin can dismiss FAILED propagation rows; dismissed rows never block                                                                                                                 |
| PA-8.6 / PA-8.11                                                  | Changed       | Distributor transfer rules checked at finalize of a MORNING_SUBMITTED paper; transfer behavior documented                                                                             |
| PA-11.3                                                           | Changed       | Timeout-to-409 mapping covers every Paper write                                                                                                                                       |
| PA-3.2                                                            | Changed       | One source for the sale-date offset                                                                                                                                                   |
| PA-13.1                                                           | Changed       | `canRevertMorning` and `canMarkNoOperation` added; `activeExecutionSession` clarified                                                                                                 |
| PA-1 to PA-3, PA-9, PA-10.1 to PA-10.5, PA-11.4 to PA-11.6 (rest) | Kept          | Existing behavior confirmed as business rules                                                                                                                                         |
| PA-19.2 / PA-19.5                                                 | Changed / New | Readiness returns `requiredActions[]`; DRAFT readiness warns when no allocation exists and no sign-off is recorded; NIGHT_SUBMITTED readiness lists the sign-off as a required action |
| PA-7.4                                                            | Changed       | Morning submit 400 carries `requiredActions[]`                                                                                                                                        |
| PA-17.2 / PA-16                                                   | Clarified     | Order for a fully closed day: mark, night submit, sign-off, morning submit                                                                                                            |
| PA-14.15                                                          | New (open)    | Stray papers cannot be removed or skipped; decision needed                                                                                                                            |
| PA-8.11                                                           | Amended       | Collections saves that change a `cash_collection` amount advance `order_paper.updated_at` (CD-7.2)                                                                                    |

---

## 16. Frontend Contract Summary

1. Call `GET /papers/current`. Use `ordering` and `delivery` by name. If `ordering` is `null`, offer "Generate" (no body). If `delivery` is `null`, tell an admin it was missed and offer a backfill with `date` and a reason.
2. Drive the buttons from `workflow` as a hint. On ANY 409 the screen reloads the selected paper and `current` (keeping the error message visible). After every successful status action (submit, finalize, reopen, revert, mark no-operation) it refreshes `current` too, so the flags of both papers stay real.
3. Before an irreversible action, call `GET /papers/:paperId/readiness` and show `problems[]` and `warnings[]`. `action` says which action it is about; `action: null` means nothing more to submit or finalize. If `requiredActions` contains `SIGN_OFF_ZERO_ALLOCATION`, show the Purchase sign-off button (PD-38); do not match on message text. The `PaperReadiness` type carries `requiredActions`.
4. On a 400 from submit-night, submit-morning or finalize, show `details[]` as a list. It contains every problem, not only the first (the shared `extractErrorMessage` renders one "• detail" line per problem).
5. A route with no business today: `PUT /papers/:paperId/sheets/no-operation` with `{ sheetIds, noOperation: true }` while the paper is DRAFT. A whole closed day is every sheet marked, then night submit, then the zero-allocation sign-off (possible only from NIGHT_SUBMITTED, PD-66), then morning submit.
6. After finalize or reopen, read `propagation` from the response. Show `IN_PROGRESS` as "later days' tray balances are updating" and `FAILED` with `failures[]`. Poll `GET /papers/:paperId/propagation` until `COMPLETE`. Show `warnings[]` from finalize.
7. If finalize answers 409 about the previous paper's propagation, send the admin to the propagation screen to retry, fix the cause, or dismiss with a reason.
8. A reopen, revert or dismiss reason is mandatory, trimmed, at most 1000 characters.
9. On a 409 "took too long, nothing was saved", the action can simply be repeated.
10. History: `GET /papers?status=&dateFrom=&dateTo=&order=&include=summary` for the filtered list with sheet counts and propagation status per row (PA-5.7, PA-5.8).
11. Per-route progress: `GET /papers/:paperId/progress` (PA-5.9). Show the timestamps as "last saved"; do not infer completeness from them, use readiness.
12. Group `problems[]` by `problemItems[i].module` and link to the module screen; use `sheetId` / `route` for the Orders and Collections ones (PA-19.6). `message` is the same text as `problems[i]`.
13. The propagation problems screen can show the paper's date and status from `row.paper` (PA-10.9). The audit screen pages with `limit` and `beforeId` and filters by `action` / `userId` (PA-20.6).
14. Every write answers with the whole paper view (PA-11.7): replace the selection and its list row from it; only `current` needs a reload. For retry and dismiss use the returned `propagation`.
15. Send `expectedStatus` (the status the screen shows) on finalize and reopen; on 409 reload (PA-11.8). Use `blockedBy` to explain a refused finalize before the click (PA-5.10). `GET /papers/by-date/:date` replaces `GET /papers?date=`.
16. Stuck papers screen: `GET /papers/stuck` (PA-5.11). Admin: per-row retry / dismiss (PA-10.11), cross-paper audit (PA-20.8), void (PA-21), CSV exports (PA-10.13, PA-20.9). `last_error` is `null` for employees (PA-10.10).
17. Void (PA-21) is offered to an ADMIN only while the paper is DRAFT. The server decides whether the paper is empty; on 409 the screen shows the message and reloads. After a void the date has no paper: the screen shows the "no paper" state, and the list and `current` are reloaded.
18. "Add missing routes" (PA-4.11) is offered next to the no-operation switches, while the paper is DRAFT.
19. Propagation problems: retry and dismiss act on one row (PA-10.11), with "all" acting on every failed row of a paper (PA-10.4, PA-10.6). The list loads 50 rows at a time (PA-10.12). The cross-paper audit log is the default view of the audit panel; a sale date narrows it to one paper (PA-20.8). CSV exports use the current filters (PA-20.9, PA-10.13).
20. History shows a "Needs attention" list from `GET /papers/stuck?days=1` (PA-5.11).

---

## 17. No-Operation Routes (new)

**PA-17.1 Purpose.** A route (sheet) that has no business on a given paper, for any reason, must not stop the day. An employee marks it instead of entering fake orders. There is no holiday calendar; the business decides per paper and per route.

**PA-17.2 Night effect.** A marked sheet is exempt from the Orders "at least one order > 0" check (PA-6.5), whether or not it has order lines (so a route whose lines were all zeroed can be marked and passes). A paper in which every sheet is marked passes the Orders check everywhere; the remaining gates still apply (with no demand, Vehicle Allocation passes with an empty allocation, and Purchase needs the zero-allocation sign-off, PD-38). The sign-off can be recorded only while purchases are editable (PD-66), so never in DRAFT: for a fully closed day the order is night submit, then sign-off, then morning submit. Readiness announces this step (PA-19.5).

**PA-17.3 Morning effect.** A marked sheet with no order line is exempt from the Orders morning checks (PA-7.5). A marked sheet that has lines is validated normally.

**PA-17.4 The flag is only about the empty-sheet rule (binding, clarified in revision 2).** At night it removes the Orders "must have an order" requirement for the sheet, even if the sheet has lines (PA-6.5, PA-17.2). At morning it removes the Orders requirements only for a sheet with no order line; a marked sheet that has lines is checked like any other (PA-7.5, PA-17.3). It does not block anything in Orders, Collections, Trays or Cash. Orders can still be entered for a marked sheet; positive orders on it still count in Vehicle Allocation and the other modules. Nothing else reads the flag.

**PA-17.5 Endpoint.** `PUT /papers/:paperId/sheets/no-operation` (was POST), body `{ sheetIds: number[] (1 to 200, unique), noOperation: boolean }`. Only while the paper is DRAFT (else 400 `Routes can only be marked or unmarked as no-operation while the paper is DRAFT (paper is X)`). Every sheet id must belong to the paper (else 400). Employees can mark and unmark freely until night submit. Returns the refreshed paper (`{ paper, workflow, propagation }`).

**PA-17.6 Idempotent.** Setting a value a sheet already has changes nothing and writes no audit entry. The call does not advance `order_paper.updated_at`.

**PA-17.7 Data.** `order_sheet.no_operation Boolean @default(false)`. Sheets created by generation start unmarked.

---

## 18. Revert Morning Submit (new)

**PA-18.1 Purpose.** An error found after the morning submit but before the financial close must be correctable without finalizing the paper first.

**PA-18.2 Endpoint.** `POST /papers/:paperId/revert-morning` (ADMIN), body `{ reason }` (PA-9.1 rules). Order of checks: paper exists (404) -> status is MORNING_SUBMITTED (else 400 `Only a MORNING_SUBMITTED paper can be reverted to NIGHT_SUBMITTED (paper is X)`) -> transition legal -> status NIGHT_SUBMITTED, `morning_entry_submitted_at` cleared, audit entry written with the reason. Response: the paper view (PA-11.7).

**PA-18.3 Why back to NIGHT_SUBMITTED, not to REOPENED (binding).** Nothing was finalized, so there is no propagation and no ledger to undo, and the morning submit itself left nothing behind except the status and its timestamp (PA-7). NIGHT_SUBMITTED re-opens the widest correction surface: delivered quantities, morning collections, direct collections, bank deposits, route expenses and denominations, purchases, trays and the MORNING allocation (PA-2.4). REOPENED would keep direct collections, deposits and allocation locked and forbid new order lines (OD-7.11), and it is meant for financially closed days.

**PA-18.4 Consequences (informational).**

- The grid keeps showing delivered quantities, because the morning-entry-saved flag stays (OD-3.4).
- A changed MORNING allocation can make saved purchases stale; that is the designed behavior (PD-65) and blocks the next morning submit until re-saved.
- The morning submit must pass the full completion checks again (PA-7.2).
- Revert has no previous-paper rule and no chronological rule.
- Revert advances `order_paper.updated_at`, so open Cash Settlement and Distributor Transfer screens become stale (PA-8.11).
- Not available from DRAFT, NIGHT_SUBMITTED, FINALIZED or REOPENED. A night submit is still permanent (OD-2.2).

---

## 19. Readiness (new)

**PA-19.1 Purpose.** Submit and finalize are effectively irreversible, and their only "dry run" used to be the real thing. Readiness runs the same checks and commits nothing.

**PA-19.2 Endpoint.** `GET /papers/:paperId/readiness` (EMPLOYEE). 404 if the paper is missing. Response `{ paperId, status, action, ready, problems[], warnings[], requiredActions[] }`.

| Paper status                | `action`         | Checks run                         |
| --------------------------- | ---------------- | ---------------------------------- |
| DRAFT                       | `SUBMIT_NIGHT`   | PA-6.2                             |
| NIGHT_SUBMITTED             | `SUBMIT_MORNING` | PA-7.2                             |
| MORNING_SUBMITTED, REOPENED | `FINALIZE`       | PA-8.2, PA-8.4 and PA-8.6          |
| FINALIZED                   | `null`           | none (`ready: false`, empty lists) |

`problems[]` holds everything that would block, including the previous-paper block for finalize (which the real action reports as a 409 before the other checks). `warnings[]` holds the PA-8.9 findings and the PA-19.5 DRAFT notice. `requiredActions[]` holds steps the user must take, as data (PA-19.5). `ready` is true only when there is an action and no problem.

**PA-19.3 Same checks, same exemptions.** Readiness uses the very same collectors as the real actions, including PA-6.5, PA-7.5 and PA-8.3, so the two cannot disagree except through concurrent edits.

**PA-19.4 It is a snapshot.** Another user can change data right after it returns, so the real action rechecks everything (PA-13.2). It runs in a repeatable-read transaction (not serializable), so it cannot cause serialization failures for employees saving at the same time. It is throttled to 30 per minute per user (PA-1.2). **Standing rule (revision 2):** a readiness collector must never write. The database cannot enforce a read-only transaction here, so this is a review rule: the collectors of Orders, Collections, Vehicle Allocation, Purchase, Dairy Trays, Distributor Transfer and Cash Settlement were reviewed and only read. Any new collector must keep it that way.

**PA-19.5 The zero-allocation sign-off is announced (binding, new).** A paper with no allocation above 0 and no recorded sign-off cannot pass morning submit (PD-38, PD-54). Paper reports this in three places, all using the Purchase test `isZeroAllocationSignOffPending` (PD-70):

1. **DRAFT readiness:** a non-blocking entry in `warnings[]`: `Purchase: no vehicle allocation exists yet. If none is saved, a zero-allocation sign-off is required after night submit and before morning submit`. It is a warning because the sign-off cannot be recorded in DRAFT (PD-66) and a MORNING allocation may still be saved. It never changes `ready`.
2. **NIGHT_SUBMITTED readiness:** `requiredActions` contains `SIGN_OFF_ZERO_ALLOCATION`. The same fact is also in `problems[]` as the Purchase gate message, because the morning submit is blocked by it.
3. **Morning submit 400:** the error body carries `requiredActions` (PA-7.4).
   `requiredActions` is `[]` for MORNING_SUBMITTED, REOPENED and FINALIZED. `SIGN_OFF_ZERO_ALLOCATION` is the only value today; a new value needs a new decision. Nothing else about readiness or the gates changes.

**PA-19.6 Structured problems (binding, new in revision 3).** `problemItems[]` has the same length and order as `problems[]`; item `i` describes `problems[i]`. Each item is `{ module, sheetId, route, message }`:

- `message` is exactly the string in `problems[]` (and in the `details[]` of the real action's 400). Nothing about the strings changed.
- `module` is one of `PAPER`, `ORDERS`, `COLLECTIONS`, `VEHICLE_ALLOCATION`, `PURCHASE`, `DAIRY_TRAYS`, `DISTRIBUTOR_TRANSFER`, `CASH_SETTLEMENT`: the gate that produced the problem. `PAPER` is only the previous-paper block of PA-8.2 / PA-8.4.
- `sheetId` and `route` (the group name) are set when the gate ran for one sheet (Orders and Collections), otherwise `null`.
  A message that repeats on several sheets is listed once (the first), as in PA-6.4, so the two lists stay aligned. The 400 bodies of submit-night, submit-morning and finalize are unchanged: they do not carry `problemItems`. A new `module` value needs a new decision.

---

## 20. Audit Log (new)

**PA-20.1 What is recorded.** One row in `paper_audit_log` per Paper action, written in the same transaction as the action, so an action and its record succeed or fail together.

| `action`                  | Written by                                                                                                    | Notes                                                                                                                                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GENERATED`               | generate (new paper), or generate that adds sheets to an existing DRAFT paper (PA-4.4)                        | new paper: `details`: sale date, sheet count. Added sheets: `details`: `saleDate`, `existingPaper: true`, `sheetsAdded`, `groupIds`                                                                 |
| `GENERATED_BACKFILL`      | generate for a past date                                                                                      | `reason` mandatory                                                                                                                                                                                  |
| `NIGHT_SUBMITTED`         | submit-night                                                                                                  | from and to status                                                                                                                                                                                  |
| `MORNING_SUBMITTED`       | submit-morning                                                                                                | from and to status                                                                                                                                                                                  |
| `MORNING_REVERTED`        | revert-morning                                                                                                | `reason`                                                                                                                                                                                            |
| `FINALIZED`               | finalize                                                                                                      | `details.warnings` when there were any (PA-8.9)                                                                                                                                                     |
| `REOPENED`                | reopen                                                                                                        | `reason`                                                                                                                                                                                            |
| `SHEET_OPERATION_CHANGED` | mark no-operation                                                                                             | `details`: `sheetIds` and `routes` (group names) of the sheets that actually changed (not every requested one). It does NOT record whether the call marked or unmarked, nor a count (flag PA-14.22) |
| `PROPAGATION_RETRIED`     | propagation retry (paper-wide, or one row: `details.scope: "ROW"`, `outboxId`, `type`, `lastError`, PA-10.11) | `details.requeued` for the paper-wide form                                                                                                                                                          |
| `PROPAGATION_DISMISSED`   | propagation dismiss (paper-wide, or one row as above)                                                         | `reason`, `details.dismissed[]` (id, type, error) for the paper-wide form                                                                                                                           |

Each row also has the paper, the acting user (`user_id`; a user who appears in the audit log cannot be deleted, HI-5, so the column is never nulled; deactivate instead), `from_status`, `to_status` and `created_at`. A call that changes nothing (an existing paper returned by generate with no sheet to add, a retry with nothing failed, a no-op marking) writes nothing. Automatic supersession of old FAILED rows (PA-10.7) is a system action and is not audited.

**PA-20.2 Scope (binding, amended H-3).** Only Paper actions are in `paper_audit_log` (and the purchase rate recalculation, tray re-evaluation and order reprice entries written into it). Cash Settlement saves, Collections saves, purchase deletes / purge and client / distributor rate changes are recorded separately in `change_audit_log` (CS-14.4, CD-1.5, PD-62, OD-10.16). Orders quantity edits and tray-return edits are still not audited (OD / CT-14.1 / DT-14.1 unchanged).

**PA-20.3 Read.** `GET /papers/:paperId/audit` (ADMIN) returns the newest 500 entries, newest first, each with the user's id, username and name. 404 if the paper is missing. Audit rows are deleted only with their paper.

**PA-20.4 What the audit log does not replace.** The paper row's own timestamps and `reopen_reason` keep their "latest value" meaning (PA-2.6). The audit log is the history.

**PA-20.5 Data.** New table `paper_audit_log` and enum `PaperAuditAction` (migration `20261022_paper_lifecycle_audit`, additive only).

**PA-20.6 Audit paging and filters (binding, new in revision 3).** `GET /papers/:paperId/audit` accepts optional `action`, `userId`, `limit` and `beforeId`. The answer is still a plain array, newest first, so with no parameter nothing changes (up to 500 entries, PA-20.3).

| Parameter                                                                                                                                                                                                                | Rule                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `action`                                                                                                                                                                                                                 | One of the `PaperAuditAction` values in PA-20.1, exactly as written, else 400.                                                                                                    |
| `userId`                                                                                                                                                                                                                 | A positive integer (else 400): only that user's entries.                                                                                                                          |
| `limit`                                                                                                                                                                                                                  | An integer. Omitted or 0: 500. Above 500: 500. Negative: 1. A non-integer is 400.                                                                                                 |
| `beforeId`                                                                                                                                                                                                               | A positive integer (else 400): only entries with an id below it.                                                                                                                  |
| `dateFrom`, `dateTo`                                                                                                                                                                                                     | Strict `YYYY-MM-DD` (else 400), IST calendar days, both ends inclusive, either may be given alone; `dateFrom` later than `dateTo` is 400. Compared with the entry's `created_at`. |
| Every integer is plain digits, at most 2147483647 (above: 400); an empty value is "not given".                                                                                                                           |
| To read the next page, send the id of the last entry received as `beforeId`; a page shorter than `limit` is the last one. Filters combine (all must match). There is no total count. The log stays ADMIN-only (PA-20.3). |

**PA-20.7 Entries carry the paper (binding, new).** Each audit entry also has `order_paper: { id, sale_date }`.

**PA-20.8 Cross-paper log (binding, new).** `GET /papers/audit` (ADMIN) takes the PA-20.6 parameters plus `paperId` (positive integer) and returns the same entries across all papers, newest first, same paging. It is declared before `:paperId`.

**PA-20.9 Audit export (binding, new).** `GET /papers/audit/export` and `GET /papers/:paperId/audit/export` (ADMIN, 10 per minute) return the same entries as CSV (attachment `paper-audit.csv`): id, paper_id, sale_date, action, from_status, to_status, user, reason, details (JSON), created_at. Text cells that start with `=`, `+`, `-`, `@`, a tab or a carriage return are prefixed with `'` so a spreadsheet never runs them. Same filters and the 500-row limit as PA-20.6.

---

## 21. Void Paper (new)

**PA-21.1 Purpose.** A paper created by mistake must stop blocking every later finalize (PA-8.2).

**PA-21.2 Endpoint.** `POST /papers/:paperId/void` (ADMIN, 10 per minute), body `{ reason }` (PA-9.1 rules). Order of checks: paper exists (404) -> status is DRAFT (else 400 `Only a DRAFT paper can be voided (paper is X)`) -> the paper holds no saved data (else 409 `This paper holds saved data and cannot be voided (order lines: n, collection rows: n, vehicle allocations: n)`) -> the paper is deleted. Response `{ voided: true, paperId, saleDate }`.

**PA-21.3 What happens (binding).** In one serializable transaction: a row is written to `paper_void_log` (paper id, order date, sale date, status, reason, acting user, sheet count), any propagation rows of the paper are deleted, and the paper is deleted. Its sheets, dairy-tray header, audit rows and every other child go with it through the existing cascades. Both dates become free, so the paper can be generated again.

**PA-21.4 Read.** `GET /papers/voided` (ADMIN) returns the newest 200 `paper_void_log` rows. The log has no relation to the paper table and is never deleted by the application.

**PA-21.5** A paper past DRAFT cannot be voided. Unwinding one stays a revert / reopen matter (PA-18, PA-9).
