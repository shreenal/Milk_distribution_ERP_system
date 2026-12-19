# Review findings — checked against the code

Scope: every point in the reviewer's list A to G, checked against `server/src`, `client/src` and
`server/prisma/schema.prisma`.
Verdicts: **True** (the code does this), **Not true** (the code does something else),
**Partly** (some of the claim holds, some does not), **Cannot confirm**.
This document comes from reading the source. Nothing was run.

Summary:

| Group | True | Partly | Not true |
| --- | --- | --- | --- |
| A. Doc contradictions | 5 | 2 | 1 |
| B. Suspected bugs | 5 | 3 | 4 |
| C. Security and config | 9 | 2 | 0 |
| D. Audit gaps | 3 | 0 | 0 |
| E. Business logic | 5 | 2 | 2 |
| F. Schema | 3 | 2 | 0 |
| G. Performance | 2 | 2 | 0 |

The most important result: four of the "bugs" are not bugs. The product-link update cannot change
the product or distributor (B2). A unique violation becomes a 409, not a 500 (B9). The route expense
save creates its parent settlement row (B11).

---

## A. Contradictions between documents

### A1. Finalize on a REOPENED paper and cash settlement — **True: the Cash Settlement trace is wrong**

- `paper-validation.service.ts` → `collectFinalizeChecks`: for a `REOPENED` paper it runs the
  completion checks with `includeCashSettlement: false`, then adds `collectCashWarnings`.
- So the cash findings are warnings. Finalize does not refuse.
- `validateReconciliationOnFinalize` still exists in `cash-settlement-validation.service.ts` and
  would throw, but Paper never calls it. The module's own decision file (CS-12.5 amendment,
  PA-8.3) says it is unused.
- `docs/CASH_SETTLEMENT_FLOW_TRACE.md` lines 105-108 say it "refuses with ...", which reads as if
  finalize is blocked. Fix that paragraph.

### A2. Employees and the ADMIN-only master lists — **True, and the route index rows are wrong**

- `employees.controller.ts`, `banks.controller.ts` and `expense-types.controller.ts` are all
  `@Roles('ADMIN')` at class level.
- `CashSettlementPage.tsx` loads `useActiveBanks`, `useActiveEmployees` and
  `useActiveExpenseTypes`, waits for all three, and then shows the first query error instead of the
  page. An employee gets 403 on all three, so the page shows "Failed to load cash settlement".
- `docs/ROUTE_INDEX.md` lines 454, 469 and 480 say "client method only" for those three `/active`
  routes. That is wrong: the cash settlement screen calls them.

### A3. Dairy tray header creation — **Partly**

- The header is created in more places than the trace lists. `dairy-trays.repository.ts` →
  `getOrCreateDairyTrayPaper` is called from the purchase recalculation path
  (`dependency-orchestrator.service.ts` → `recalculateCurrentPaper`) and from the tray propagation
  job that finalize queues (`dairy-trays-propagation.service.ts`).
- A paper generated today therefore has a header before anyone opens Dairy Trays. The "not
  generated" message can only fire for old papers, or after someone deletes the row.
- The screen message itself (DAIRY_TRAYS trace) is not wrong, only incomplete.

### A4. Audit of voided papers — **Not true**

- The void flow writes `paper_void_log`, deletes the propagation rows, then deletes the paper
  (`paper.service.ts` → `voidPaperService`). The audit rows cascade with the paper.
- `docs/PAPER_AUDIT_FLOW_TRACE.md` says exactly that at line 146. The table row at line 184 ("log
  rows may have existed before the void") says the same thing about the past, not something else.

### A5. Dismissed rows — **Partly**

- "A `DISMISSED` row is never a problem" is true: `problemFilter` in
  `propagation-outbox.repository.ts` matches `FAILED` or a stale `PENDING`/`PROCESSING` only.
- The later sentence says the schema allows a second dismiss and that the guard is the filter. That
  is accurate as written (the schema has no check), but the API cannot dismiss the row twice: the
  update is filtered by the same problem filter, so a `DISMISSED` row matches nothing.
- So there is no contradiction in behaviour. The second sentence should say the API refuses.

### A6. Priority race — **True: the Distribution trace is wrong**

- `schema.prisma` → `distributor_product_priority` has `@@unique([group_id, product_id, priority])`
  as well as `@@unique([group_id, product_id, distributor_id])`.
- The service checks for a duplicate before the write. Two concurrent saves can both pass that
  check, but then one insert fails on the unique index. `AllExceptionsFilter` maps `P2002` to 409.
  No priority number is lost.
- `docs/DISTRIBUTION_MASTERS_FLOW_TRACE.md` line 208 ("one priority number can be lost") is wrong.

### A7. Typo in Collections — **True**

- `docs/COLLECTIONS_FLOW_TRACE.md` line 151: "`ClientTrays`-style request checks".

### A8. Ticked checkboxes — **True**

- All 243 rows are ticked. The legend says a tick means "checked the row", and nothing was executed.
  That is how I ticked them: each row has a trace that covers its endpoint. If a tick is meant to
  mean "verified by running", they should be unticked.

---

## B. Likely real bugs

### B1. Throttle key behind a proxy — **True, if a proxy is in front**

- `user-throttler.guard.ts`: a valid bearer token keys on `user:<id>`, otherwise on
  `req.socket.remoteAddress`. The comment says this is deliberate (SEC-3), to stop a client
  spoofing `X-Forwarded-For`.
- Fixed (Decision Register B1): `main.ts` now defaults `trust proxy` to 0 when `TRUST_PROXY_HOPS` is unset, and `env.validation.ts` defaults it to 0.
  Behind nginx or a load balancer, `socket.remoteAddress` is the proxy for every anonymous request,
  so all logins and refreshes share one bucket: 20 logins and 60 refreshes a minute for the whole
  site.
- An expired access token makes `jwt.verify` throw, so the refresh call falls back to that same key.
- This only bites when a proxy terminates the connection. Direct connections are fine.

### B2. Product link update has its checks commented out — **Not true**

- The commented-out block in `product-links.service.ts` is dead code, but
  `update-product-links.dto.ts` declares only `is_active`, and the global pipe has
  `forbidNonWhitelisted`. Sending `product_id` or `distributor_id` is a 400, so the product and
  distributor cannot change and history cannot be re-pointed.
- Delete has no application guard, but `master_product_link` is referenced by order lines, purchase
  entries and both rate tables with a restricting foreign key, so the database refuses it and the
  filter returns 409. The message is generic, not the usage message of a hand-written guard.

### B3. Rate guard looks incomplete — **Not true**

- Deactivation is guarded. `assertChangeAllowed` maps an inactive `before`/`after` to `null`, so
  active→inactive falls into the "only one side" branch and checks the old range.
- The one-day extension for distributor rates is deliberate: `purchase-commercial.service.ts`
  resolves a `PREVIOUS_DAY` brand's rate for the day before the sale date (PD-67, PD-80). The guard's
  extension covers exactly that. Order selling rates fall back to the distributor rate on the sale
  date (`orders.repository.ts` → `getSellingRatesBatch`), so the guard is wider than needed there.
  Wider is safe: it can refuse a harmless edit, not allow a harmful one.

### B4. Stuck queue rows don't block anything — **Partly**

- Only `FAILED` blocks the next finalize (`paper-validation.service.ts` →
  `getPreviousPaperBlock`, `countFailedPropagations`). That part is true.
- "Forever" is not accurate: `propagation-outbox.relay.service.ts` re-queues `PROCESSING` rows stuck
  longer than 2 minutes, retries dispatch 5 times, then marks the row `FAILED`. A lost `PENDING` row
  is picked up again by the 5-second relay.
- So the real residue is narrow: while a row is `IN_PROGRESS`, a later paper can be finalized on a
  ledger that is still catching up. That is the design (the outbox is the record), not an accident.

### B5. Reopen leaves cash deposits unchecked — **Partly**

- On `REOPENED`, `workflow-status.constants.ts` allows `ROUTE_EXPENSES` and
  `ROUTE_DENOMINATIONS` but not `DIRECT_COLLECTIONS` or `BANK_DEPOSITS`. True.
- Finalize is not silent: it adds every deposit problem and route mismatch as a
  `Cash settlement: ...` warning, and stores the warnings in the audit row. An admin can finalize
  past them, but the screen and the record show them.

### B6. Reports leak what Collections hides — **True**

- `collections.builder.ts` omits the admin columns for an employee. The reports do not.
- `day-report.service.ts` → `buildCollections` sums `online_collection` and `bank_deposit` for every
  caller; `buildPurchase` returns `purchaseRate` and `purchaseAmount`. The controller is
  `@Roles('EMPLOYEE')`, so any employee gets them.
- `client-statement` is `@Roles('EMPLOYEE')` and takes any `clientId`; there is no per-user scope
  anywhere in the system.
- `GET /orders/sheet/:sheetId/items` → `orders.repository.ts` → `getSheetItems` returns the whole
  `order_sheet_items` row, including both rates and both distributor ids.

### B7. Silent tray leakage — **True**

- `tray-calculation.service.ts` → `buildTakenMap` skips an item with `tray_type_id === null`
  without a message. Both tray ledgers therefore ignore it.
- `products.service.ts` → `getConfigurationStatus` checks the order unit, distributor links and
  rates, not tray rules.
- Purchase has an admin re-evaluate tool; Orders has none, so a line frozen with a null or wrong
  tray type can only be fixed in SQL.

### B8. Orders: clearing a cell does nothing — **True, and deliberate**

- `OrdersPage.tsx` → `handleCellValueChanged`: a blank drops the local edit, so the saved value
  comes back. OD-5.1 documents this ("blank means no entry, type 0 to cancel").
- The modules do differ: Collections stores a blank as 0 (CD-2.1), Purchase treats it as no entry,
  Allocation has its own rule. Each is documented, but the behaviours are not the same.

### B9. Unique violations probably become 500s — **Not true**

- `all-exceptions.filter.ts` → `mapPrismaError` maps `P2002` (and SQLSTATE 23505, which includes raw
  SQL) to a 409. `P2003` is 409, `P2025` is 404.

### B10. `no_operation` is not enforced on writes — **True**

- Neither the Orders module nor the Collections module reads `no_operation` (no match in either
  folder). Only `paper-validation.service.ts` uses it, to skip the submit checks.
- Data saved on a no-operation sheet is stored, and it reaches the day report and client statement.

### B11. Expenses need a settlement row — **Not true**

- `cash-settlement.repository.ts` → `applyExpenseChanges` upserts a `cash_route_settlement` for each
  sheet that receives a new expense, then inserts the expense with that id. There is no foreign-key
  failure on the first expense.

### B12. Reopen cascades into finalized papers — **Partly**

- True: `client-trays-propagation.service.ts` → `cascadeOpeningBalance` deliberately does not check
  the paper status, so it rewrites opening and closing balances on later `FINALIZED` sheets
  (CT-15.3). It writes no audit row on those papers.
- The record is the outbox row that carries the cascade, and an unchanged sheet is not written. It
  is a decision, not an oversight.

---

## C. Security and config

- **Swagger and the secure cookie depend on `NODE_ENV` — True.** `main.ts` enables Swagger unless
  `NODE_ENV === 'production'`; `auth-cookie.service.ts` falls back to
  `NODE_ENV === 'production'` for `Secure`. Joi defaults `NODE_ENV` to `development`, so a deployment
  without it gets public docs and a non-secure cookie.
- **`SameSite=lax` default — True.** Different sites never receive the refresh cookie. The env var
  exists for that case (`REFRESH_COOKIE_SAMESITE=none` forces `Secure`).
- **Refresh across tabs — True.** `client/src/shared/api/http.ts` uses `navigator.locks`, which needs
  a secure context. The comment says so. A tab that loses the race gets a 401 and clears its session;
  only a replay later than 15 seconds revokes every token.
- **Role changes do not revoke tokens — Partly.** `users.service.ts` revokes only on a password
  change or deactivation. But `jwt.strategy.ts` loads the user and returns `user.role.name` from the
  database on every request, so a demotion takes effect at once, not after 15 minutes.
- **Last-admin race — True.** `users.service.ts` counts other admins and then updates, outside any
  transaction. Two concurrent demotions can both pass.
- **Custom roles — True.** `roles.guard.ts` ranks only `ADMIN` (2) and `EMPLOYEE` (1). Any other
  role name compares as `undefined` and gets 403 on every route. Roles can still be created.
- **CSV — Partly.** `paper-query.util.ts` → `toCsv` prefixes `= + - @`, tab and CR, and quotes, so
  formula injection is handled. The silent caps are real: 200 rows for problems, 500 for audit.
- **No per-route scoping — True.** `users` has no group or route column, and no query filters by the
  caller's routes.
- **Health and docs — True.** `health.controller.ts` has no guard, so `/health/ready` is anonymous.
  `app.controller.ts` has `JwtAuthGuard` and `RolesGuard` and no `@Roles`, and the guard returns false
  when no role is declared, so `GET /api` is always 403.
- **Usernames and emails case-sensitive — True.** `String @unique` in PostgreSQL. `Admin` and `admin`
  can coexist.
- **Login password length — True.** `LoginDto` allows 128 characters; bcrypt compares 72 bytes, so
  two long passwords that share the first 72 bytes both work.

---

## D. Audit and traceability gaps

- **Unaudited money edits — True.** `recordChange` is called only from purchase, collections, cash
  settlement and the two rate tables. Orders night/morning saves, client trays, dairy trays and
  vehicle allocation write nothing. A delivered quantity changed on a REOPENED paper leaves no row.
- **No audit on master writes — True.** Products, clients, groups, users and roles write no audit
  row. GST and role changes are examples.
- **User delete check misses `change_audit_log` — True.** `users.repository.ts` → `hasHistory` counts
  `paper_audit_log`, `purchase_paper.signed_off_by` and `paper_void_log`. `change_audit_log.user_id`
  has no foreign key, so rows can point at a deleted user.

---

## E. Business-logic gaps

- **Client opening balances — Partly.** `client-statement.service.ts` does start from an opening
  outstanding, but it computes it from FINALIZED papers before the range
  (`sumFinalizedClientCollectionsBefore`). So the statement does not start at zero, but there is no
  field to enter dues that predate the system.
- **Cash carry-forward — True.** No table or column holds a cash balance between days. Each
  settlement is per paper.
- **`office_cash_collection` — True.** `cash-settlement.calculator.ts` builds route cash from
  `cash_collection` only. Night office cash is never part of route cash, office cash or deposits; it
  shows up only in report totals.
- **Transfer owner — Not true.** `distributor-transfer.builder.ts` takes `item.owner_distributor`, the
  value frozen on `order_sheet_items`, not `master_client.owner_distributor_id`. Changing a client's
  owner distributor does not move past transfers.
- **Client category supplier update — Partly.** `client-categories.service.ts` validates the new
  supplier (active, with a procurement rule) but does not check open paper activity, while delete
  does. Past lines are safe because each line freezes its supplier id.
- **Transfer rule deletion — True.** `transfer-rules.service.ts` → `assertNotNeeded` counts delivered
  lines on papers that are not FINALIZED. A rule used only by FINALIZED papers can be deleted, and
  re-finalizing one of them then fails validation.
- **Manual `pricing_quantity` — True.** `create-product-order-unit.dto.ts` takes a number; nothing
  compares it with `packaging_size`, `packaging_unit` or `units_per_order_unit`. `packaging_unit` is
  a free-text string on `master_product`.
- **Morning orders and quantity source — Not a gap.** `workflow-state.service.ts` →
  `resolveUseOrderedQuantity` decides: ordered quantity until the first morning save, delivered after
  it. Allocation plans from ordered quantities; purchase requirements come from the saved allocation.
- **No capacity check — True.** `master_vehicle.capacity` is stored and validated as a number only.
  `vehicle-allocation.scenario.save.spec.ts` (V-72) shows an allocation far above capacity is
  accepted.

---

## F. Schema

- **NULLS-NOT-DISTINCT index — True.** `master_product_identity_nulls_equal_key ... NULLS NOT DISTINCT`
  exists only in `migrations/20261206143446_integrity_hardening_raw/migration.sql`. It is not in
  `schema.prisma`, so a regenerated migration can drop it, and the Prisma nullable unique does not
  treat two NULLs as equal.
- **Outbox strings and dedupe — Partly.** `type` and `status` are plain strings. But `enqueue` reuses
  an existing `PENDING` row with the same type, paper and resume point, and the queue uses a
  deterministic job id (`outbox-<id>-...`). So repeated recalculation does not stack duplicate
  pending work. It can still add rows over time, because completed rows are kept.
- **No cleanup — True.** Nothing deletes `refresh_token`, `propagation_outbox` or the audit tables.
  The only deletes are the cascade when a user or paper is removed.
- **Possibly unused columns — Partly.** `applies_to_packaging` is used by `resolveTrayRule`.
  `dairy_tray_transaction.remarks` is unused (kept on purpose, DT-14.2). `capacity` is unused.
  `hsn_code` is stored and validated but not read by any flow. `master_driver` is used by the vehicle
  master (count and link) but no transaction refers to a driver.
- **Overlapping rate ranges — True.** Both rate tables are unique on `(…, effective_from)` only.
  Resolution orders by `effective_from` descending and takes the first match, so the newest start
  wins and an overlap is silently resolved.

---

## G. Performance and scale

- **Unbounded scans — Partly.** The opening lookup is `DISTINCT ON` over all earlier history of the
  group (`client-trays.repository.ts`, `dairy-trays.repository.ts`) and the forward check reads every
  later sheet of the group in one query. Both are set-based, not row loops, but neither is bounded by
  a date window.
- **Per-request cost — True.** `JwtStrategy.validate` reads the user from the database on every
  request, and `UserThrottlerGuard` verifies the same token separately.
- **Payload limits — Partly.** Client trays allow 5000 entries and the client sends every shown
  column, with no local size check (`ClientTraysPage.tsx` only refuses an empty save). Whether a
  large route passes the 1 MB body limit depends on the data, so this is a risk, not a shown failure.
- **`GET /products` unpaged — True.** `products.repository.ts` → `findAll` includes brand, group,
  type, packaging type and order unit with its type, and takes no page.

---

## Where the reviewer's list is wrong

These four points are not bugs in the code:

1. **B2** — the product link update cannot change the product or distributor; the DTO allows only
   `is_active`.
2. **B9** — unique and foreign-key violations are mapped to 409 by the global filter.
3. **B11** — the expense save creates its parent settlement row with an upsert.
4. **B3** — deactivating a rate is guarded, and the one-day extension matches the purchase gatepass
   rule.

## Where the docs need a fix

1. `docs/CASH_SETTLEMENT_FLOW_TRACE.md` — finalize on a REOPENED paper reports warnings; it does not
   refuse (A1).
2. `docs/DISTRIBUTION_MASTERS_FLOW_TRACE.md` — the priority unique index prevents a lost number (A6).
3. `docs/ROUTE_INDEX.md` — the three `/active` master rows are used by the Cash Settlement screen (A2).
4. `docs/COLLECTIONS_FLOW_TRACE.md` — "`ClientTrays`-style" typo (A7).
5. `docs/PAPER_CONTROL_FLOW_TRACE.md` — the API cannot dismiss the same row twice (A5).

## Source files read

- `server/src/main.ts`, `app.module.ts`, `app.controller.ts`, `config/env.validation.ts`
- `common/guards/user-throttler.guard.ts`, `common/filters/all-exceptions.filter.ts`,
  `common/transactions/db-errors.ts`, `common/services/rate-change-guard.service.ts`,
  `common/calculators/cash-settlement.calculator.ts`, `common/calculators/tray-calculation.service.ts`
- `modules/transactions/auth/{auth.controller.ts,auth.service.ts,auth-cookie.service.ts,jwt.strategy.ts,roles.guard.ts,dto/login.dto.ts}`
- `modules/transactions/paper/{paper.service.ts,paper.repository.ts,paper.controller.ts,paper-query.util.ts,services/paper-validation.service.ts}`
- `modules/transactions/workflow/{workflow-state.service.ts,constants/workflow-status.constants.ts}`
- `modules/transactions/{orders,collections,client-trays,dairy-trays,purchase,cash-settlement,distributor-transfer,propagation-queue,dependencies}` (services, repositories, builders read)
- `modules/masters/{products,clients,fleet,finance,administration,distribution}` (controllers, services, repositories, DTOs read)
- `modules/reports/{day-report,client-statement}`
- `health/health.controller.ts`, `prisma/schema.prisma`, `prisma/migrations/20261206143446_integrity_hardening_raw/migration.sql`
- `client/src/features/paper/modules/paper-level/cash-settlement/pages/CashSettlementPage.tsx`,
  `client/src/features/paper/modules/sheet-level/orders/pages/OrdersPage.tsx`,
  `client/src/features/paper/modules/sheet-level/client-trays/pages/ClientTraysPage.tsx`,
  `client/src/shared/api/http.ts`

This document comes from reading the source. Nothing was run.

---

## Status after Decision Register implementation (2026-12-15)

The decisions taken after this audit are recorded in `docs/DECISION_REGISTER_IMPLEMENTATION.md`.
Summary by decision:

- A1, A3, A5, A6, A7: documentation wording fixed in this pass.
- A2: active bank, employee and expense-type lists are open to EMPLOYEE (and ADMIN).
- B1: anonymous throttle key is `req.ip`; `TRUST_PROXY_HOPS` default 0 in both `main.ts` and `env.validation.ts`.
- B2: dead product-link block removed; delete has a usage-count guard.
- B6: online/bank collections and purchase rate/amount masked for non-ADMIN in day report and client statement; the six rate and bill amount fields masked on `/orders/sheet/:sheetId/items`; derived totals and outstanding use visible fields only.
- B8: blank/null equals 0 across Orders, Collections, Purchase, Vehicle Allocation, Client Trays, Dairy Trays and Cash Settlement; DTOs, services, frontend and tests updated; `trays_returned` is NOT NULL default 0.
- B10: no-operation sheets reject Orders writes (including reprice) and Collections writes and are excluded from reports, statements, requirements, client tray ledgers and route cash; marking is refused when data exists; one-off impact SQL added.
- C1, C2: Swagger only with `ENABLE_SWAGGER=true`; refresh cookie Secure by default; same-site requirement documented.
- C3: client retries refresh once after a short delay on 401.
- C5: active admin rows locked before last-admin checks.
- C6: roles fixed; role write routes removed; Roles page read-only; role assignment limited to ADMIN and EMPLOYEE; migration fails if `EMPLOYEE` is missing, then moves users on other roles to EMPLOYEE.
- C7: CSV export hard ceiling 100000 with a loud 413 error.
- C9a, C9b: `/health/ready` returns only a status (the 503 body also carries `requestId` from the error filter); `GET /api` and AppController/AppService removed.
- C10: username/email lowercased on create, update and login; migration cleans data and aborts on collisions.
- C11: login password limited to 72 bytes.
- D1: audit rows on every real save of Orders, Client Trays, Dairy Trays and Vehicle Allocation.
- D2: sensitive master changes audited.
- D3: `change_audit_log.user_id` FK with Restrict; orphans set to NULL in the migration.
- E1: `client_adjustment` table, ADMIN API, audit, statement integration (backend only; no UI yet).
- E5: supplier change blocked while open papers use the category.
- E6: transfer rule usage counts delivered lines on papers of every status.
- F1: startup check fails if `master_product_identity_nulls_equal_key` is missing.
- F2: outbox type/status are database enums.
- F3: daily retention job for refresh tokens and finished outbox rows.
- F4: `dairy_tray_transaction.remarks` removed.
- G2: token verified once per request and shared between throttler and auth guard; one user read stays.
- G3: Client Trays send only edited cells.
- G4: `GET /products` paging and search (name, code, HSN code, brand, product group, product type, packaging type).
