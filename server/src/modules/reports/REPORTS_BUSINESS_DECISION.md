# Reports Module: Business Decisions (Source of Truth)

**Scope:** modules/reports/ (client statement, day report). If code and this file disagree, this file wins. If silent, STOP and ask.

## 1. Access

**RP-1** Both reports require login and the EMPLOYEE role (ADMIN passes). Read-only; they write nothing.

## 2. Client statement (GET /reports/client-statements/:clientId?from&to&category)

**RP-2 (binding)** Product columns are named from the order line, never the live catalog: `product_label` and `order_unit_name` (OD-10.4). Columns are keyed by product id. If a product's label changed inside the range, the column is headed by the label on its most recent line; every day's quantities are unaffected. Each product in the response carries `productName` and `orderUnitName`.
**RP-3 (as implemented)** Only lines and collections of FINALIZED papers count. Opening outstanding is the sum of earlier finalized bills minus earlier finalized collections for the same client and category. A day appears if it has a sale or a collection. `from` later than `to` is 400.

## 3. Day report (GET /reports/day-report?date)

**RP-4 (binding)** A sales row's product is `{ productId, productCode, productLabel, orderUnitName }`, taken from the order lines of the paper; if the product was renamed mid-paper the newest line's label is used. From 2026-12-12 a new line's `productLabel` is the product name (OD-9.13); older frozen labels keep their original text, because a label never changes after it is written. `productCode` is still the unique auto code, never the HSN. Purchase rows print the entry's frozen `product_label` and fall back to live names only for a legacy null (PD-81). The former live fields (brand, group, type, packaging, size, unit) are removed from sales rows. Breaking change for any client that read them.
**RP-5 (as implemented)** Only a FINALIZED paper can be reported; otherwise 404.
**RP-6 (known limitation)** The distributor-transfer section prints live brand, group and distributor names, because `distributor_transfer` rows carry no label. Vehicle, distributor, client and tray type names are live everywhere by design (OD-10.4, PD-81) except tray types, which are locked once used (OD-10.15). Add a label to transfers only if they become a printed document.

## 4. Open items

**RP-7 (resolved)** `date`, `from` and `to` are validated as `YYYY-MM-DD` by the DTO and parsed with `parseStrictDate` (PA-3.4) in both controllers. A value with a time part or a timezone is a 400.

**RP-8 (binding, documented, M-6)** Both reports show the admin-phase collection amounts (`online`, `bankDeposit`) to every EMPLOYEE. The admin-column projection of Collections (CD-3.8) applies to the Collections screens only. It is deliberately NOT applied here: a statement's outstanding balance and a day's grand total include those amounts, so hiding them from employees would print wrong balances. If the business wants them hidden, the reports need a separate role-split design (a different decision).

**RP-9 (binding, documented, L-8)** The day report lists every route of the paper in `cashRouteSettlement`, including routes with no money. Cash Settlement hides a route of a deactivated group that has no money (CS-4.2). The difference is intended: the day report is a record of the whole paper.

**RP-10 (binding, M-2)** The opening outstanding of the client statement is computed by database aggregates (sum of earlier finalized bills minus sum of earlier finalized collections of the same client and category, rounded to 2 decimals). Same figure as before RP-3, without reading every earlier row.

## Decision Register amendments (2026-12-15)

- **B6 masking (overrides RP-8):** both reports stay open to EMPLOYEE, but for non-ADMIN callers online and bank collection amounts are returned as 0, the day report collection grand total is recomputed from the visible fields, and purchase rate/amount are returned as 0. In the client statement, totalPaid, dayBalance, opening outstanding and running outstanding are also computed from visible fields only, so the hidden amounts cannot be derived from the totals.
- **B10:** data of no-operation sheets is excluded from the day report, cash route settlement and day report cash section, and from client statements including opening outstanding.
- **E1:** client statements include signed client adjustments from `client_adjustment`: adjustments dated before `from` enter opening outstanding; adjustments inside the range appear as an `adjustment` row amount and move outstanding. Totals include `adjustment`.
