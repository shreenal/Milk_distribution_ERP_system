# Master data — distribution — end-to-end flow trace

Scope: section 9 of `docs/ROUTE_INDEX.md`, subsections 9.1 to 9.7. Seven modules
and 43 rows.
Source read only. No app, server or database was run.
Base path: every backend path below is served under the global prefix `/api`.

Sections:

1. Shared layers
2. Distributors (`/masters/distributors`)
3. Transfer rules (transfer rules panel)
4. Procurement rules (expanded row)
5. Distributor product rates (rates panel)
6. Product links (distribution panels)
7. Distributor product priorities (`/masters/groups` priorities panel)
8. Groups (`/masters/groups`)

---

## 0. Shared layers

These run for every route in this section. Later sections do not repeat them.

**Guards.** Every controller has `@UseGuards(JwtAuthGuard, RolesGuard)` and
`@Roles('ADMIN')` at class level. An EMPLOYEE is 403 on every route, including
the active lists that fill selectors on the clients and products pages.

**Validation.** The global pipe applies each DTO with `whitelist` and
`forbidNonWhitelisted`. `ParseIdPipe` checks every numeric id.

**Two rate rules run for both rate tables** (client rates in the clients trace,
distributor rates here): `RateChangeGuardService` and `recordChange`. The guard
refuses a rate edit that could change the price of a paper already
`MORNING_SUBMITTED` or `FINALIZED`. Distributor rates pass `lookbackDays = 1`,
because a `PREVIOUS_DAY` brand reads its rate one day before the sale date (PD-80),
so the affected range is one day wider. Client rates pass 0.

**Client layer.** The same five-file pattern as the products section: `api`,
`queries` with key `["<name>"]`, `mutations` that show a toast and invalidate the
list key, a page and a modal. Pages use `useMasterCrud` or their own state. The
distributors page is the biggest: it holds the distributor table, the transfer
rules panel, the procurement rules panel, the rates panel and the links panel.
The products page carries its own copy of the same API clients
(`features/masters/products/api/distributor-product-rates.api.ts`,
`.../product-links.api.ts`, `.../distributor-product-priorities.api.ts`), and
both copies point at the same routes.

---

## 1. Distributors (`/masters/distributors`)

Six rows: list, active, one, create, update, delete.

- **List/active:** every distributor sorted by name, or only the active ones.
  No paging or search on the server.
- **Create:** the name must be free, case-insensitive, else 409 `Distributor with
  this name already exists.` Then create.
- **Update** (serializable transaction):
  1. The name must stay free.
  2. Deactivating a distributor that is the supplier of at least one **active**
     client category is 409: `<n> active client category supplier record(s) still
     use this distributor. Change their supplier first.`
  3. Update.
- **Delete:** read, then delete, with no usage count. The database refuses a
  distributor that other rows point to.
- **Client:** `DistributorModal`; the active list feeds the clients modal and the
  product configuration panels. `GET :id` has no caller.

**Thin here.** No guard on delete. A distributor can be deactivated while open
papers still expect it as an owner, because only client categories are counted.

---

## 2. Transfer rules (transfer rules panel)

Six rows: list, active, one, create, update, delete. A rule says "this supplier
distributor gives product to this owner distributor".

- **Create:**
  1. Both distributors must exist (404 each).
  2. The supplier and the owner cannot be the same: 409 `Supplier distributor and
     owner distributor cannot be the same.`
  3. The same pair is 409 `Transfer rule already exists.`
  4. Create.
- **Update** (serializable transaction): the merged pair is checked for
  existence, difference and duplicates. Then, when the rule is being deactivated
  **or** the pair changes, `countUsage` counts delivered order lines on papers of
  **every** status and answers 409 with the count: `<n> delivered order line(s)
  need this transfer rule. Clear those lines first, then change the rule.`
  (E6). A rule used by any paper cannot be changed, deactivated or deleted.
- **Delete:** inside a serializable transaction, the same `countUsage` runs,
  then delete when the count is 0.
- `GET :id` and `GET active` have client methods but no screen call.
- **Client:** the distributors page creates and edits pairs; the transfers
  generated on a paper use these rules, but that logic lives in the paper modules.

**Thin here.** Usage counts delivered lines on papers of every status; a rule
with no delivered line can still be deleted (E6).

---

## 3. Procurement rules (expanded row)

Six rows: list, active, one, create, update, delete. A rule says "this
distributor supplies this brand and product group under this category".

- **Create:**
  1. `validateReferences`: the distributor, the brand and the product group must
     exist (404 each).
  2. The rule's category must equal the product group's category, else 400
     `Rule category <X> does not match product group category <Y>.`
  3. The same distributor, category, brand and group is 409 `Procurement rule
     already exists.`
- **Update** (serializable transaction): the merged values go through the same
  checks. Then, if the rule was counting and now is not — it is deactivated, or
  its distributor or category changes — `assertNoClientLosesSupplier` asks which
  active client categories use that distributor as their supplier for the category
  and would have no other active rule left. Any hit is 409, naming up to ten
  clients and "and N more", with the advice to change the suppliers first.
- **Delete:** inside a serializable transaction, the same check runs for an active
  rule, then delete.
- `GET active` is used by the clients categories panel; `GET :id` has no screen
  caller.
- **Client:** the distributors page (expanded row) and the products configuration
  view read and write rules.

**Thin here.** The "loses supplier" check looks at active client categories only,
so an inactive client is not considered. The category cannot be moved away from
the group's category.

---

## 4. Distributor product rates (rates panel)

Six rows: list, active, one, create, update, delete. A row holds
`purchase_rate`, `selling_rate`, `effective_from`, `effective_to`, `is_active`
for one product link.

- **Create** (actor id from the token):
  1. A null `effective_from` is 400. No value defaults to now.
  2. The product link must exist (404 `Product link not found`).
  3. A bad date order is 400.
  4. Inside a serializable transaction: `assertChangeAllowed(null, after, 1, tx)`;
     a duplicate on the link and start date is 409; create; `recordChange` writes
     an audit row with entity `distributor_product_rate` and action `CREATE`.
- **Update:** merge dates, check the range, check duplicates, then
  `assertChangeAllowed(before, after, 1, tx)`, update, audit with `before` and
  `after`. The compared value is `purchase_rate|selling_rate`, so a change to
  either rate counts.
- **Delete:** `assertChangeAllowed(before, null, 1, tx)`, delete, audit.
- **Client:** the distributors page and the products page both read and write
  these rows.

**Thin here.** Same as client rates: the guard is date-based and names at most
five papers. Two copies of the API client exist.

---

## 5. Product links (distribution panels)

Six rows: list, active, one, create, update, delete. A link ties a product to a
distributor; rates hang off the link.

- **Create:** the distributor must exist (404), the product must exist (404), and
  the pair must be free, else 409 `Product link already exists`. Then create.
- **Update** (serializable transaction): most field checks are commented out in
  the source, so a change of product or distributor is **not** re-checked here.
  The one live rule: deactivating a link that is active is 409 when
  `countOpenUsage` finds order lines, allocations or purchases on papers that are
  not `FINALIZED`: `This link is used by order lines, allocations or purchases of
  papers that are not FINALIZED. Finalize those papers first, then deactivate the
  link.` The reason is OD-8.9 / VA-6.5: work frozen to a link cannot be recreated
  after it disappears.
- **Delete:** read, then delete, with no usage count.
- `GET active` and `GET :id` have client methods but no screen call.
- **Client:** the links panel on the distributors page and the products page.

**Thin here.** The update does not check a changed product or distributor pair,
and it does not check duplicates, because that code is commented out. Delete has
no guard at all, so a link that history depends on is refused only by the
database.

---

## 6. Distributor product priorities (`/masters/groups` priorities panel)

Seven rows: list, active, one, create, update, delete, and
`GET /group/:groupId/product/:productId`. A row gives a distributor a priority
number for one product in one group.

- **Create:**
  1. `validateReferences`: the group, the product and the distributor must exist
     (404 each, with the id in the message).
  2. The same group, product and distributor is 409
     `Distributor product priority already exists for this distributor.`
  3. The same group, product and priority number is 409
     `Priority already exists for this group and product.`
- **Update:** the merged row goes through the same checks, ignoring its own id.
- **Delete:** read, then delete. No usage count.
- `GET group/:groupId/product/:productId` returns the rows for that pair; a client
  method exists but no screen calls it.
- **Client:** the priorities panel on the groups page and the product
  configuration view.

**Thin here.** No transaction wraps the checks and the write, so two concurrent
saves can both pass the duplicate check. The database then refuses one of them on
`@@unique([group_id, product_id, priority])`, and the global filter turns that into
a 409. No priority number is lost, but the loser gets a generic conflict message.
The lookup route is unused.

---

## 7. Groups (`/masters/groups`)

Six rows: list, active, one, create, update, delete. A group is a delivery route:
it has a name, an optional vehicle and an active flag. It is the unit that a paper
sheet belongs to, and clients belong to a group.

- **Create:** the name must be free, case-insensitive, else 409 `Group name
  already exists`; when a vehicle is given it must exist (404 `Vehicle not
  found`). Then create.
- **Update:** the same name check, ignoring its own id, and the same vehicle
  check when the vehicle is being set (a null vehicle is allowed and skips the
  lookup). No usage check: a group can be renamed after papers were made, and old
  sheets keep their own `group_name` copy.
- **Delete:** read, then delete, with no usage count.
- **Client:** `GroupsPage` with `useMasterCrud`, the groups modal with a vehicle
  selector (active vehicles), and the priorities panel. The active list fills the
  clients modal. `GET :id` has no caller.

**Thin here.** No transaction and no usage guard on update or delete. Any
employee-facing screen that needs a group reads the active list, which is ADMIN
only, so a non-admin cannot load that selector.

## Where each layer is thin or absent

| Module | Thin or absent layer |
| --- | --- |
| Distributors | Delete has no usage count; deactivation counts only active client categories. |
| Transfer rules | Delivered lines on papers of every status block change, deactivate and delete (E6). |
| Procurement rules | Only active client categories are counted. |
| Distributor product rates | Date-based guard, at most five papers named, two client copies. |
| Product links | Dead commented-out update block removed; delete has a usage-count guard with a clear message (B2). |
| Distributor product priorities | No transaction around check and write; lookup route unused. |
| Groups | No transaction, no usage guard; rename does not reach past sheets. |
| All | ADMIN only, no paging, no audit row except the two rate tables. |

## Source files read

Server: `modules/masters/distribution/distributors/{distributor.service.ts,distributor.repository.ts}`,
`transfer-rules/transfer-rules.service.ts`,
`procurement-rules/procurement-rules.service.ts`,
`distributor-product-priorities/distributor-product-priorities.service.ts`,
`modules/masters/products/distributor-product-rates/distributor-product-rates.service.ts`,
`product-links/product-links.service.ts`,
`modules/masters/clients/groups/groups.service.ts`,
`common/services/rate-change-guard.service.ts`,
`common/audit/change-audit.js` usage,
`common/transactions/transaction-runner.ts`,
`common/pipes/parse-id.pipe.ts`,
`transactions/auth/{auth.guard.ts,roles.guard.ts,roles.decorator.ts}`.

Client: `features/masters/clients/pages/ClientsPage.tsx`,
`features/masters/products/pages/ProductsPage.tsx`,
`features/masters/shared/hooks/useMasterCrud.ts`.

This document comes from reading the source. Nothing was run.
