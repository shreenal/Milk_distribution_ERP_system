# Master data — products — end-to-end flow trace

Scope: section 7 of `docs/ROUTE_INDEX.md`, subsections 7.1 to 7.9. Nine master
modules and 56 endpoint rows.
Source read only. No app, server or database was run.
Base path: every backend path below is served under the global prefix `/api`.

Sections:

1. Shared layers
2. The common master CRUD shape
3. Products (`/masters/products`)
4. Product groups (`/masters/product-groups`)
5. Product types (`/masters/product-types`)
6. Packaging types (`/masters/packaging-types`)
7. Order unit types (`/masters/order-unit-types`)
8. Product order units (`/masters/product-order-units`)
9. Brands (`/masters/brands`)
10. Dairies (`/masters/dairies`)
11. Trays and tray rules (`/masters/trays`)

---

## 0. Shared layers

These run for every route in this section. Later sections do not repeat them.

**Guards on every controller.** Each master controller carries
`@UseGuards(JwtAuthGuard, RolesGuard)` and `@Roles('ADMIN')` **at class level**.
So every route, including the `findAll` lists that fill dropdowns on other
pages, needs a valid token and the ADMIN role. An EMPLOYEE gets 403 on all of
them. `JwtAuthGuard` re-reads the user on each request, so a deactivated admin
is 401 at once.

**Validation.** The global `StrictParamValidationPipe` runs the DTO with
`whitelist` and `forbidNonWhitelisted`: an unknown field is a 400, not ignored.
`ParseIdPipe` on every `:id` accepts a whole number from 1 to 2147483647 and
otherwise answers 400 before the service runs. Money and quantity fields use
`@DecimalNumber` and `strictNumber`, which refuse a numeric string that a plain
`@IsInt` would coerce.

**Small services, one repository each.** The pattern is controller → service →
repository. The service holds the rules and the message text. The repository
holds the Prisma calls. There is no mapper: the Prisma row is returned as it is,
with `include`d relations.

**Two write styles.** Where a rule must be checked against the row as it is right
now, the service wraps the check and the write in
`runSerializableTransaction`. A stale form then cannot slip past a check that was
made before the transaction. Where there is no such rule, the service writes
through the repository directly.

**Usage guards.** A master row that appears in past business documents cannot be
renamed or restructured. Each service asks a `count*` repository method first and
answers 409 with a message that says what to do instead. The counts come from the
same set of tables: `order_sheet_items`, `order_sheet_product`,
`vehicle_allocation`, `vehicle_allocation_anomaly`, `purchase_entry` and
`distributor_transfer`, plus tray tables where the row is a tray row.

**Delete.** `delete` calls `findById` first, so a missing row is 404. Some
services then count usage and refuse with 409; the rest rely on the database to
refuse a row that other tables still reference. There is no soft delete: a row is
removed, and the "deactivate" advice in the client text is a manual choice.

**Client layer.** Each module has the same five files: `api/*.api.ts` (axios
calls), `queries/use*.ts` (`useQuery`, key `["<name>"]`, `staleTime` 5 min,
`gcTime` 10 min, active and by-id variants nested under the same key),
`mutations/useCreate*`, `useUpdate*`, `useDelete*`, a page and a modal.
`BrandsPage` is the reference: it uses `useMasterCrud` for the modal and delete
state, and `MasterPageHeader`, `MasterPageState`, `MasterAddButton`,
`MasterConfirmDialog` for the frame. Every mutation shows a `toast` and
invalidates its list key, so the table redraws from a fresh read.
`useMasterCrud.handleSubmit` keeps the modal open on an error, so typed input is
not lost.
The Products table searches and pages on the server (G4). On the other pages in
this section the search box filters on the client; their server lists have no
search or paging.

---

## 1. The common master CRUD shape

Say it once; every module below follows it except where noted.

- **List** `GET /api/<name>`: controller calls the service's `findAll`, which
  calls the repository's `findMany`. No filter, no paging, no search. Products is
  the exception (G4: `page`, `pageSize` and `search`). A sort and some `include`s
  are applied in the repository. The page reads it with `useQuery`.
- **Active list** `GET /api/<name>/active`: same, with `where: { is_active: true }`.
  Used to fill selectors on other pages. Where the module has no `is_active`
  column, the route does not exist.
- **One** `GET /api/<name>/:id`: `ParseIdPipe`, then 404
  ``<X> with ID <id> not found.`` when it is missing.
- **Create** `POST /api/<name>`: the service checks the references (a foreign id
  that must exist) and the case-insensitive duplicate name, then creates. A
  missing reference is 404, a duplicate is 409.
- **Update** `PATCH /api/<name>/:id`: read, check, write; the locked fields are
  listed per module below.
- **Delete** `DELETE /api/<name>/:id`: read, maybe count usage, delete.
- **Response:** the raw row, or the row with its relations. The page then
  invalidates its query key, and the list is read again.

---

## 2. Products (`/masters/products`)

Seven rows: list, active, one, configuration, create, update, delete. The client
page is `ProductsPage` with `ProductModal`, plus a configuration panel that reads
`GET :id/configuration`.

**Create.** `ProductsService.create` runs these checks in order:
1. Brand exists, else 404.
2. Product group exists, else 404.
3. Product type, when given: must exist (404) and must belong to the same brand
   (400 `Product type does not belong to the selected brand.`).
4. Packaging type, when given: must exist.
5. A MILK group with a packaging type is refused (400, OD-3.7). The client also
   clears the field and disables it for a MILK group.
6. Product order unit must exist.
7. `findDuplicate` on brand, group, type, packaging type, size and unit: 409
   `A product with the same configuration already exists.`
8. `findDuplicateName` on brand and name, case-insensitive: 409.
Then `createWithCode` runs one Prisma `$transaction`: create the row, build the
code `PRD` plus the zero-padded id, and update the row with that code. The
database index `master_product_identity_nulls_equal_key` is the last defence;
`rethrowIfDuplicate` turns its error into the same 409, so a race cannot create
two identical products.

**Update.** The brand cannot change (400). The structural fields (group, type,
packaging type, size, unit) and the order unit cannot change **once the product is
used**. Inside a serializable transaction the service re-reads the row
(`findById(id, tx)`), calls `isLockedChange(dto, current)` and, when it is true,
`countUsage`. A count above zero is 409 with the long message that says to create
a new product and deactivate the old one. The re-read matters: a stale form that
sends yesterday's unit would otherwise look like "no change". Old lines keep the
label they froze, so a rename is allowed.

**Delete.** `findById` then `delete`, with no usage count in the service. A
product that other rows still point to is refused by the database. The client
adds " Mark the product as inactive instead." to the toast when the answer is
409.

**Configuration** `GET :id/configuration` with optional `asOf` and `clientId`:
- `asOf` defaults to today (Asia/Kolkata) plus the generation offset, the sale
  date of a paper generated today (`istCalendarDate`, `addDaysUtc`,
  `GENERATION_SALE_DATE_OFFSET_DAYS`).
- The repository loads the product with active product links, their active
  distributor rates and active client rates (newest first), the tray rules that
  match the product, the procurement rules for its brand, group and category, and
  the distributor product priorities.
- The service decides a status: `UNCONFIGURED` when the order unit is missing or
  no active distributor link exists; `PARTIAL` when some active link has no
  distributor rate that is in force on `asOf`; else `READY`. Missing client rates
  add an issue but do not change the status.
- The answer adds `configurationStatus` (the flags, the counts, the issues) and
  `evaluatedAsOf`.

**Client.** `ProductModal` holds the form with `react-hook-form` and a zod
schema. It loads brands, groups, types, packaging types and order units with the
active/list queries, filters product types by the chosen brand, disables the
packaging type for a MILK group, and sends `null` (not `undefined`) for a cleared
type so the backend receives the clear. `useCreateProduct` and `useUpdateProduct`
invalidate `["products"]` and `["product-configuration"]`; update also
invalidates `["distributor-product-links"]`.

**Thin here.** The list is paged and searched on the server (G4). `search`
matches name, code, HSN code, brand, product group, product type and packaging
type names. `findActive` still returns every active row with five relations.
`delete` has no usage count of its own. The configuration status is advisory:
nothing blocks an order on it.

---

## 3. Product groups (`/masters/product-groups`)

Five rows. The group holds the `category` (`MILK` or `NON_MILK`) that every
product and every report inherits, so its rules are the strictest.

- **Create:** case-insensitive name check, 409
  `Product Group '<name>' already exists.`
- **Update** (inside a serializable transaction):
  - A category change is refused with 409 when procurement rules exist for the
    group, or when any product of the group appears in a transaction (OD-10.7).
  - A change **to** MILK is refused with 409 when any product of the group has a
    packaging type (OD-3.7).
  - A name change is refused with 409 when products of the group are in use, and
    the new name must still be free.
- **Delete:** only `product_tray_rule` rows are counted, and a tray rule that
  points at the group is 409 `Product group is in use by tray rules.`
- **Client:** `ProductGroupModal` is reused by the products page, the
  distributors page and the trays page. `GET :id` exists but no screen calls it.

**Thin here.** The delete does not count products, procurement rules or
transactions directly; the database decides. The category is the one field that
changes behaviour across the whole system, and only these three guards stand
before it.

---

## 4. Product types (`/masters/product-types`)

Five rows. A type belongs to a brand.

- **Create:** brand must exist (404); the name must be free **for that brand**
  (409).
- **Update:** a name change is refused with 409 once the type's products appear
  in orders, allocations, purchases or transfers. A brand change is refused with
  409 while products or tray rules use the type. The new brand/name pair must be
  free.
- **Delete:** 409 `Product type is in use by products or tray rules.` when any
  product or tray rule points to it.
- **Client:** the products modal filters the list by the chosen brand; `GET :id`
  exists but no screen calls it.

---

## 5. Packaging types (`/masters/packaging-types`)

Five rows. Same shape as product types, but the name is unique across the whole
table, not per brand.

- **Update:** a name change is refused with 409 once products of that packaging
  type appear in transactions.
- **Delete:** 409 `Packaging type is in use by products or tray rules.`
- **Client:** used by the products modal and the trays page; `GET :id` has no
  caller.

---

## 6. Order unit types (`/masters/order-unit-types`)

Five rows, the simplest module in the section. Name unique, case-insensitive.
Update checks only the name. Delete checks only that the row exists, and the
database refuses a row that a product order unit still uses. `GET :id` has no
caller.

---

## 7. Product order units (`/masters/product-order-units`)

Five rows, but the interesting one is update. A product order unit holds the
conversion: `order_unit_type_id`, `units_per_order_unit`, `pricing_quantity` and
`pricing_unit`.

- **Create:** the order unit type must exist (404). There is no duplicate check.
- **Update** inside a serializable transaction: a change to any of the four
  conversion fields, or to the unit type, is 409 when the unit is used by
  products that appear in orders or purchases:
  `This order unit is used by products that appear in orders or purchases. Create
  a new order unit and point the products to it instead.`
- **Delete:** no usage count in the service; the database decides.
- The products modal shows each unit as
  `unit type - units per order unit units - pricing quantity pricing unit`.

**Thin here.** Allocation, purchase and transfer quantities are stored in this
unit with no unit snapshot of their own, so a change here would reinterpret old
numbers. Only the usage count stands in the way, and only for update, not for
delete.

---

## 8. Brands (`/masters/brands`)

Six rows: list, active, one, create, update, delete. A brand belongs to a dairy.

- **Create:** name free (409), dairy exists (404).
- **Update** inside a serializable transaction:
  - A name change is 409 once the brand's products or tray types appear in
    orders, allocations, purchases, transfers or tray ledgers, because the name
    is printed in grid headers, labels and tray ledgers (OD-10.15).
  - A change of `gatepass_date_policy` is 409 while a `MORNING_SUBMITTED` or
    `FINALIZED` paper holds a purchase of this brand
    (`countCompletedPurchaseEntries`): reopen or revert those papers first.
  - A new dairy must exist.
- **Delete:** no usage count; the database decides.
- **Client:** `BrandsPage` uses `useMasterCrud`. The brand name field is locked
  in the modal while editing (`disabled={productId !== null}` in the products
  modal follows the same idea). `GET :id` has no caller, and the active list
  fills the products, trays, product types and procurement selectors.

---

## 9. Dairies (`/masters/dairies`)

Six rows. Name unique. Create checks the name; update checks the name and
ignores its own id. Delete only checks that the row exists. `active` and `:id`
exist but no screen calls them. **Thin here:** a dairy that brands point to can
be deleted only if the database refuses it, and no service check explains that.

---

## 10. Trays and tray rules (`/masters/trays`)

Two resources, twelve rows.

**Tray types (`/api/tray-types`, six rows).** A tray type is a colour plus a
brand. List, active, one, create, update, delete.
- **Create:** the brand must exist (404); the colour must be free for that brand
  (409).
- **Update** inside a serializable transaction:
  - Deactivating (`is_active: false`) is 409 while active tray rules still point
    at the type, and the message says how many.
  - A brand change is 409 while any tray rule or any usage exists.
  - A colour change is 409 once the type appears in orders, purchases or tray
    ledgers, because the ledgers show the colour with no snapshot of their own
    (OD-10.15).
  - The brand/colour pair must stay free.
- **Delete:** 409 `Tray type is referenced by historical orders or purchases` when
  used.

**Tray rules (`/api/tray-rules`, six rows).** A rule maps a combination of
product group, brand, product type and packaging type to a tray type. `null` in a
field means "any".
- **Create** inside a serializable transaction:
  1. `validateReferences` checks every id that is given (404 each) and that a
     product type belongs to the given brand.
  2. A brand is required, either directly or through a brand-specific product
     type; without one it is 400, because tray types are brand-specific.
  3. The tray type must belong to that brand (400).
  4. When the rule is active, the tray type must be active (400
     `Tray type is inactive. Activate it or choose another tray type.`).
  5. `findDuplicate` on the same four keys and tray type: 409
     `Tray rule already exists.`
- **Update:** the same checks, plus: the tray type is checked for "active" only
  when the rule will be active **and** the type is being repointed or the rule is
  being reactivated. So a rule can be edited while its tray type is inactive, as
  long as it stays inactive.
- **Delete:** only `findById`, then delete.
- `GET /active` and `GET :id` exist with a client method, but no screen calls
  them.
- **Client:** the trays page and the products page (tray configuration) create
  and edit rules. The active list is not used.

**Thin here.** `GET :id` on tray rules is unused. Rule delete has no usage check.
The duplicate rule compares four nullable keys, so "any" rules can be added
freely beside specific ones and the resolution order lives in the paper modules,
not here.

## Where each layer is thin or absent

| Module | Thin or absent layer |
| --- | --- |
| Products | Server paging and search exist (G4); delete has no usage count; configuration status is advisory. |
| Product groups | Delete counts only tray rules. Category is guarded, not locked. |
| Product types, packaging types | Only names and usage are guarded; delete relies on the count or the database. |
| Order unit types | No usage check at all. |
| Product order units | No duplicate check; delete has no usage count, though quantities depend on it. |
| Brands | Delete has no usage count; the gatepass policy rule needs a manual reopen. |
| Dairies | No usage check on delete; `active` and `:id` have no caller. |
| Tray types, tray rules | Unused `:id`/`active` routes on rules; rule delete has no usage check. |
| All | ADMIN only, so no employee can even read the lists; no paging; D2 audits only sensitive master changes (product GST/order unit, brand gatepass policy, vehicle identity), not every write. |

## Source files read

Server: `modules/masters/products/products/{products.controller.ts,products.service.ts,products.repository.ts,products.constants.ts,dto/*}`,
`product-groups/{product-group.controller.ts,product-group.service.ts,product-group.repository.ts}`,
`product-types/product-types.service.ts`,
`packaging-types/packaging-types.service.ts`,
`order-unit-types/order-unit-types.service.ts`,
`product-order-unit/product-order-units.service.ts`,
`brands/{brands.controller.ts,brands.service.ts,brands.repository.ts}`,
`dairies/dairies.service.ts`,
`tray-types/tray-types.service.ts`,
`tray-rules/{tray-rules.controller.ts,tray-rules.service.ts}`,
`transactions/auth/{auth.guard.ts,roles.guard.ts,roles.decorator.ts}`,
`transactions/paper/paper-date.util.ts`,
`common/pipes/parse-id.pipe.ts`,
`common/transactions/{transaction-runner.ts,db-errors.ts}`,
`common/utils/{effective-range.util.ts,product-usage.util.ts}`,
`common/dto/{decimal-number.decorator.ts,strict-number.transform.ts}`.

Client: `features/masters/products/api/products.api.ts`,
`features/masters/products/queries/useProducts.ts`,
`features/masters/products/mutations/{useCreateProduct.ts,useUpdateProduct.ts,useDeleteProduct.ts}`,
`features/masters/products/pages/ProductsPage.tsx`,
`features/masters/products/components/ProductModal.tsx`,
`features/masters/brands/api/brands.api.ts`,
`features/masters/brands/queries/useBrands.ts`,
`features/masters/brands/mutations/useCreateBrand.ts`,
`features/masters/brands/pages/BrandsPage.tsx`,
`features/masters/shared/hooks/useMasterCrud.ts`,
`shared/api/http.ts`.

This document comes from reading the source. Nothing was run.
