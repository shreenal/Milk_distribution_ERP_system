# Master data — clients — end-to-end flow trace

Scope: section 8 of `docs/ROUTE_INDEX.md`, subsections 8.1 to 8.3. Three
modules and 17 rows.
Source read only. No app, server or database was run.
Base path: every backend path below is served under the global prefix `/api`.

Sections:

1. Shared layers
2. Clients (`/masters/clients`)
3. Client categories (categories panel)
4. Client product rates (rates panel)

---

## 0. Shared layers

These run for every route in this section. Later sections do not repeat them.

**Guards.** Each controller has `@UseGuards(JwtAuthGuard, RolesGuard)` and
`@Roles('ADMIN')` at class level, so an EMPLOYEE gets 403 even on the lists.
`JwtAuthGuard` re-reads the user from the database on every request, so a deactivated admin is 401.

**Validation.** The global pipe runs each DTO with `whitelist` and
`forbidNonWhitelisted`. `ParseIdPipe` checks every numeric id (`1` to
`2147483647`). `ParseEnumPipe(SupplyCategory)` checks the `:category` path
segment and answers 400 for anything other than `MILK` or `NON_MILK` before the
service runs.

**Transactions.** Rules that must be judged on the row as it is now run inside
`runSerializableTransaction`, so a status change cannot land between the check and
the write.

**The page.** `ClientsPage` loads clients (`useClients`), all client product
rates, distributor product links, active products, active groups and active
distributors. It uses `useMasterCrud` for add/edit/delete, a client-side search
over code, name, shop name, contact, group and owner distributor, an
`onDeleted` hook that closes the categories panel of a deleted client, and
`ClientProductRatesSection` for the rates panel. `ClientModal` takes groups and
distributors for its selectors. `GET /api/clients/:id` exists with a client
method, and the modal does not call it.

---

## 1. Clients (`/masters/clients`)

Six rows: list, active, one, create, update, delete.

**List.** `findAll` reads every `master_client` with its delivery group and
owner distributor, sorted by name. `findActive` is the same with
`is_active: true`. Neither has search, filter or paging. The active list has a
client method but no screen calls it; the modal and the rates panel use the full
list.

**Create.** `ClientsService.create`:
1. The delivery group must exist, else 404 `Delivery group not found`.
2. The owner distributor must exist, else 404 `Distributor not found`.
3. `createWithCode` runs one `$transaction`: create the row, then set the code
   `CLI` plus the zero-padded id (`CLIENT_CODE_PREFIX`, `CLIENT_CODE_LENGTH`).
   No name uniqueness check exists on a client.

**Update.** Most fields are a plain update. The delivery group is special, and
only when it is present in the body:
1. A serializable transaction re-reads the client.
2. If the group is the same, the update goes through.
3. Otherwise `hasOutstandingTrays` reads the newest ledger row of each tray type
   and category for that client in the current group and looks at the closing
   balance. A non-zero balance is 409 `This client still has trays outstanding on
   the current group. Record the returns first, then move the client.`
4. `hasOpenPaperActivity` looks for an order line or a collection of the client
   on a paper whose status is not `FINALIZED`. A hit is 409 `This client has
   orders or collections in a paper that is not FINALIZED. Finalize those papers
   first, then move the client.`
5. Only then the group changes. A new group must exist.

So a client can move group only with clean trays and no open paper.

**Delete.** Read, then delete, with no usage count in the service. A client with
orders, collections or tray history is refused by the database. The confirm text
on the page tells the user to mark the client inactive instead.

**Thin here.** No code/name duplicate check. The group-move rule reads only the
latest ledger row per tray type and category, so an older non-zero balance hidden
behind a later zero row is not seen. Deactivation is a manual field, not a
separate route, and nothing blocks an order for an inactive client here.

---

## 2. Client categories (`/masters/clients`, categories panel)

Five rows: list, list by client, create, update, delete. A client category is a
row per client and `SupplyCategory` (a composite key `client_id_category`). It
names the supplier distributor for that category.

**Reads.** `GET /client-categories` lists every row with client and supplier.
`GET /client-categories/client/:clientId` first checks that the client exists
(404 `Client not found`), then lists that client's rows by category. The index
marks the global list as having no screen caller; the panel uses the per-client
route.

**Create** (serializable transaction):
1. The client must exist (404).
2. `validateSupplier`: the distributor must exist **and** be active, else 400
   `Distributor <id> is not active or does not exist`.
3. The distributor must have an active procurement rule for that category, else
   400 `Distributor <id> has no active procurement rule for category <category>`.
4. A row for the same client and category is 409
   `Client category already exists`.
5. Create.

**Update** (`PATCH /:clientId/:category`, body carries the supplier):
1. The row must exist (404 `Client category not found`).
2. The same supplier checks run again.
3. The supplier is replaced.

The category itself cannot change: it is part of the key, so a new category is a
new row.

**Delete** (serializable transaction): the row must exist, then
`hasOpenCategoryActivity` looks for an order line of that category (through the
product group) or a collection of that category on a paper that is not
`FINALIZED`. A hit is 409 `This client has orders or collections of this category
in a paper that is not FINALIZED. Finalize those papers first, then remove the
category.` Otherwise the row is deleted.

**Thin here.** The panel reads per client, so a screen that shows all categories
has no route. The supplier check reads the procurement rule and the distributor
status but nothing stops the supplier being deactivated later. Category create,
supplier change and delete write a `CLIENT_SUPPLIER_CHANGED` audit row (D2). A
supplier change is blocked while a non-FINALIZED paper has orders or collections
of that category (E5).

---

## 3. Client product rates (rates panel)

Six rows: list, active, one, create, update, delete. A rate row links a client
and a product link, and carries `selling_rate`, `effective_from`,
`effective_to` and `is_active`.

**Reads.** `findAll` and `findActive` read the rows with their relations, sorted
in the repository. `GET :id` is 404 `Client product rate not found`. The panel
loads the whole list and joins it on the client to build the table; `active` and
`:id` have a client method but no screen call.

**Create** (`POST`, actor id taken from the token):
1. `effective_from` null is 400 `Effective from date cannot be null`. With no
   value, it defaults to now.
2. The client must exist (404), and the product link must exist (404).
3. `assertDateRange`: an end before the start is 400.
4. Inside a serializable transaction:
   a. `RateChangeGuardService.assertChangeAllowed(null, after, 0, tx)` — see
      below.
   b. `findDuplicate` on client, product link and effective date: 409
      `Client product rate already exists`.
   c. Create, then `recordChange` writes an audit row: entity
      `master_client_rate_product`, action `CREATE`, user id, `after`.

**Update** (serializable transaction):
1. The row must exist.
2. The dates are merged with the stored ones and checked the same way.
3. A duplicate on the merged start date, other than this row, is 409.
4. `assertChangeAllowed(before, after, 0, tx)`.
5. Update, then an audit row with `before` and `after`.

**Delete** (serializable transaction): read, `assertChangeAllowed(before, null,
0, tx)`, delete, then an audit row with `before`. So a rate that a completed
paper still uses cannot be deleted either.

**The rate guard (`RateChangeGuardService.assertChangeAllowed`).** It works out
which IST calendar sale dates the edit could affect:
- A create or a delete affects the whole effective range of the row.
- If only the end date moved, only the days between the old and new end are
  affected.
- Otherwise both the old and the new ranges are affected.
It then looks for papers with status `MORNING_SUBMITTED` or `FINALIZED` whose sale
date falls in those ranges and takes the first five. Any hit is 409: `This rate
change would alter pricing of completed papers: <dates and statuses>. Reopen or
revert those papers first, or make the change effective from a later date.`
`DRAFT`, `NIGHT_SUBMITTED` and `REOPENED` papers do not block, because they are
still being priced or are the admin's correction channel. The range is
deliberately wider than needed, so it can refuse a harmless edit but never allows
a harmful one.

**Thin here.** The guard is date-based, not value-based: an edit that does not
change the price but moves the dates is still judged by the dates. Only five
papers are named in the message. No route lists "who changed which rate" for a
person; the audit rows are read elsewhere. Two client copies of the rates API
exist in the app (clients and products), and both point at the same routes.

## Where each layer is thin or absent

| Module | Thin or absent layer |
| --- | --- |
| Clients | No duplicate check; latest-row tray check only; delete has no usage count; active list unused. |
| Client categories | Global list unused; supplier can be deactivated later; supplier changes are audited (D2). |
| Client product rates | Guard is date-based; only five papers listed; `active`/`:id` unused; audit rows have no screen here. |
| All | ADMIN only, no paging, no search on the server. |

## Source files read

Server: `modules/masters/clients/clients/{clients.controller.ts,clients.service.ts,clients.repository.ts}`,
`client-categories/{client-categories.controller.ts,client-categories.service.ts,client-categories.repository.ts}`,
`client-product-rates/client-product-rates.service.ts`,
`common/services/rate-change-guard.service.ts`,
`common/audit/change-audit.js` usage,
`transactions/paper/paper-date.util.ts`,
`common/pipes/parse-id.pipe.ts`,
`common/transactions/transaction-runner.ts`,
`transactions/auth/{auth.guard.ts,roles.guard.ts,roles.decorator.ts}`.

Client: `features/masters/clients/pages/ClientsPage.tsx`,
`features/masters/shared/hooks/useMasterCrud.ts`.

This document comes from reading the source. Nothing was run.
