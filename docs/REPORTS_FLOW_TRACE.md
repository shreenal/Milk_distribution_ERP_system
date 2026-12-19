# Reports — end-to-end flow trace

Scope: section 6 of `docs/ROUTE_INDEX.md`. Two routes, both backend only. No
screen in `client/` calls either one.
Source read only. No app, server or database was run.
Base path: every backend path below is served under the global prefix `/api`.

Sections:

1. Shared layers
2. `GET /api/reports/day-report?date=`
3. `GET /api/reports/client-statements/:clientId?from=&to=&category=`

---

## 0. Shared layers

These run for both routes. Later sections do not repeat them.

**No client layer at all.** There is no `reports` folder under
`client/src/features`, no API client method and no query hook. A person reaches
these routes with a tool such as curl, or from Swagger. So no screen state, no
cache entry and no error toast is involved.

**Guards.** Both controllers are decorated
`@UseGuards(JwtAuthGuard, RolesGuard)` and both handlers declare
`@Roles('EMPLOYEE')`. `RolesGuard` compares ranks (`ADMIN` 2, `EMPLOYEE` 1), so
an admin passes too. No token, an expired token, or an inactive user is 401 from
`JwtAuthGuard`. B6: online and bank collection amounts and purchase rate/amount
are returned as 0 for non-ADMIN callers. In the client statement, totalPaid,
dayBalance, opening outstanding and running outstanding use visible fields only
for non-ADMIN callers, so the hidden amounts cannot be worked out. E1: client
statements include signed client adjustments (before the range in opening
outstanding, inside the range as an `adjustment` row). B10: no-operation sheet
data is excluded where the data is sheet-level (sales, collections, client trays,
cash settlement, client statements); purchase and dairy trays stay paper-level.

**Query validation.** The global `StrictParamValidationPipe` runs the DTO. A
wrong shape is a 400 with the field messages, before any handler code runs.

**Dates.** Both controllers turn a `YYYY-MM-DD` text into a date with
`parseStrictDate` from the paper module. A bad string is 400 `Invalid date
format`. The date is the **sale date** of the paper, not a timestamp, and no
time-zone conversion happens here.

**One snapshot per report.** Both services wrap their work in
`runReadSnapshot` with `PAPER_TRANSACTION_TIMEOUT_MS` (30 seconds). Inside, every
query reads one repeatable-read view, so a paper that is reopened during the
report cannot make two parts of the same answer disagree.

**No writes.** There is no insert, update or delete anywhere in this section, no
audit row and no propagation row. Both routes are read only.

**No repository for the client.** The response shape comes from `build*`
functions in the service, not from a mapper class. Numbers are rounded to two
places with `toFixed(2)` and turned back into numbers, so the answer carries
numbers, not strings.

---

## 1. `GET /api/reports/day-report?date=`

**Trigger.** None from the app. A call from a tool or Swagger.

**Request chain.**
1. `DayReportController.generateDayReport` receives the query.
2. `DayReportQueryDto` requires `date` to match `^\d{4}-\d{2}-\d{2}$`. A miss is
   400 `date must be in YYYY-MM-DD format`.
3. `parseStrictDate` builds the date. A null result is 400 `Invalid date format`.
   The regex already passed, so this catches an impossible day such as
   `2026-02-31`.
4. `DayReportService.getDayReport` opens one read snapshot and calls
   `loadDayReport`.

**The paper lookup.**
`DayReportRepository.findOrderPaperBySaleDate` asks for the first paper with that
sale date **and** status `FINALIZED`. A `REOPENED` paper is not found, and the
answer is 404 `No finalized order paper found for sale date ...`. This is the
only gate: the report always describes the closed book for that day.

**The nine reads.** `Promise.all` runs nine queries at the same time:
1. `getSalesData` reads every `order_sheet_items` row of the paper, oldest first,
   with the product, its code and the group category.
2. `getCollectionsData` reads every `client_collection` row with its five money
   fields.
3. `getPurchaseData` reads every `purchase_entry` with the vehicle, distributor
   and product names.
4. `getDairyTrayData` reads every `dairy_tray_transaction` with vehicle and tray
   type.
5. `getClientTrayData` reads every `client_tray_transaction` with client and tray
   type.
6. `getDistributorTransferData` reads every `distributor_transfer` row of the
   paper.
7. `getCashSettlementData` reads every `order_sheet` with its collection and its
   route settlement, expenses included.
8. `getDirectCollectionsData` reads every `cash_direct_collection` with its
   employee.
9. `getBankDepositsData` reads every `cash_bank_deposit` with its bank.
A tenth read, `getPurchaseAllocationData`, happens inside the purchase builder,
because variance needs the allocated quantities.

**The builders, in plain words.**
- `buildSales` groups the item rows by product, adds quantity and final amount,
  keeps the product label frozen on the line (`buildProduct`), and totals the
  milk and non-milk parts by the product group category. Each total is a
  two-place number.
- `buildCollections` adds the five collection fields over every row and makes
  `grandTotal` from their sum. Bank deposit counts as a collection here.
- `buildPurchase`: for each purchase entry it finds the matching allocation row
  by vehicle, product, distributor, category and delivery session
  (`findAllocatedQty`, 0 when there is no match), then
  `PurchaseVarianceCalculator.calculate` gives the variance, the percentage and a
  severity band. Rows are grouped per distributor and the distributor totals and
  the grand totals are added and rounded by `roundPurchaseTotals`. The
  percentage is `|variance| / allocated × 100`, and 0 when nothing was
  allocated. The product name uses the label frozen on the entry, and only
  falls back to `brand + group` for an old row with no label.
- `buildDairyTrayMovement` groups the tray rows by tray type, adds opening,
  taken, returned and closing per type and in total. The type name is
  `brand + color`. `trays_returned` is `NOT NULL DEFAULT 0` after the migration
  (B8), so the non-null assertion is safe and totals never turn into `NaN`.
- `buildClientTrayMovement` skips rows where both taken and returned are zero,
  then counts distinct clients overall and per tray type, and sums taken,
  returned and net movement.
- `buildDistributorTransfers` groups transfers by supplier, owner, brand and
  product group, lists the product rows and totals the quantity.
- `buildCashRouteSettlement` walks each sheet:
  - route cash comes from the sheet's collections through
    `CashSettlementCalculationService.getRouteCashFromCollections`;
  - the expense total comes from the route settlement's expenses;
  - net cash is route cash minus expenses;
  - the denomination total comes from the note counts;
  - `difference` is net cash minus the denomination total, so a non-zero value
    means the counted cash does not match the book.
  It then lists each expense, each route's denominations, each direct collection
  and each bank deposit, and closes with a summary: total route cash, total
  expenses, total net cash, direct collection cash, office cash, total deposits
  and cash in hand after deposits.

**Response.** One object with `paper` (`id`, `saleDate`, `status`), `sales`,
`collections`, `purchase`, `dairyTrayMovement`, `clientTrayMovement`,
`distributorTransfers` and `cashRouteSettlement`. There is no paging, no filter
besides the date, and no export route.

**Thin here.** The route is gone if the paper is reopened, so an operator can
lose yesterday's report while someone fixes it. No caching: every call re-reads
the whole day. The tray movement asserts non-null returns. The route is open to
any employee, and the payload is large.

---

## 2. `GET /api/reports/client-statements/:clientId?from=&to=&category=`

**Trigger.** None from the app. A call from a tool or Swagger.

**Request chain.**
1. `ClientStatementController.generateStatement` takes the id from the path
   through `ParseIdPipe`, which accepts only a whole number from 1 to 2147483647.
2. `ClientStatementQueryDto` requires `from` and `to` in `YYYY-MM-DD` and a
   `category` that is a `SupplyCategory` value (`MILK` or `NON_MILK`). A wrong
   category is 400 from the enum check.
3. `parseStrictDate` runs on both dates; a null is 400 `Invalid date format`.
4. `ClientStatementService.generateStatement` opens one snapshot and calls
   `buildStatement`.

**The eight reads.** `findClientById` reads the client's id, code, name and shop
name (missing is 404 `Client not found`). Then `Promise.all` runs the other
seven:
1. `findFinalizedClientSales` reads the item rows for that client and category
   where the paper is `FINALIZED` **or** `REOPENED` and the sale date is inside
   the range.
2. `findFinalizedClientCollections` does the same for collections, filtered by
   the collection's own category column.
3. `sumFinalizedClientSalesBefore` sums the bill amounts before `from` **in the
   database** with `aggregate`, not in memory.
4. `sumFinalizedClientCollectionsBefore` sums the five money fields before
   `from` the same way.
A sixth read, `findReopenedSaleDates`, lists sale dates up to `to` whose paper is
currently `REOPENED`.

**Why REOPENED counts.** The repository drops such a paper only if it never
counted: a reopened paper was finalized before, so ignoring it would change every
later statement's opening balance while the paper is open.

**The builders, in plain words.**
- The service first checks `from > to` and answers 400 `From date cannot be
  greater than to date` when the order is wrong.
- `calculateOutstanding` is `sum(billed before from) − sum(paid before from)`,
    with `Decimal` arithmetic. For non-ADMIN callers the paid sum excludes online
  and bank collections (B6). Adjustments before `from` are added to give the
  opening outstanding (E1).
- `getProducts` keeps the newest label and unit per product, so a product renamed
  inside the range appears once, under its latest name, and the daily numbers do
  not change.
- `groupSalesByDate` and `groupCollectionsByDate` key rows by sale date as
  `YYYY-MM-DD`.
- `getReportDates` makes one sorted list of every date that has a sale, a
  collection or an adjustment, so a day with only a payment or an adjustment
  still gets a row.
- Each row: product quantities (`calculateProductQuantities`), `bill`
 (`calculateBill`), the five paid fields (`sumCollections`), `adjustment`, the
  in-range adjustment amount for that date (E1), `totalPaid`,
  `dayBalance = bill − totalPaid`, and a running `outstanding` that starts from
  the opening balance and adds each day's `dayBalance + adjustment`.
  - For non-ADMIN callers, online and bank collections count as 0 before these
  figures are calculated (B6), so `totalPaid`, `dayBalance` and `outstanding`
  use visible fields only.
- `calculateTotals` adds every column over the rows, including `adjustment`,
  and takes `outstanding` from the last row, so a range with no rows shows 0.

**Response.** `{ client, from, to, products, rows, totals, reopenedSaleDates }`.
The dates are ISO strings. `reopenedSaleDates` is the warning that some figures
in the range can still change.

**Thin here.** The range has no maximum, so a long range reads and sums many
rows. `category` is required, so a client's milk and non-milk business cannot be
seen in one call. No paging, no PDF or file output, and no client caller.

## Where each layer is thin or absent

| Endpoint | Thin or absent layer |
| --- | --- |
| `day-report` | 404 as soon as the paper is reopened; no cache; whole day read every call; `trays_returned` is NOT NULL DEFAULT 0 (B8); no-operation sheets are excluded from sales, collections, client trays and cash settlement (F-02). |
| `client-statements` | No range limit, one category per call, no export, no client caller. |
| Both | No client layer, no write, no audit, no propagation, no paging. |

## Source files read

Server: `modules/reports/report.module.ts`,
`day-report/{day-report.controller.ts,day-report.service.ts,day-report.repository.ts,dto/*}`,
`client-statement/{client-statement.controller.ts,client-statement.service.ts,client-statement.repository.ts,dto/*}`,
`reports/common/dto/date-range.dto.ts`,
`transactions/paper/paper-date.util.ts`,
`transactions/paper/paper.constants.ts`,
`common/transactions/read-snapshot.ts`,
`common/calculators/purchase-variance.calculator.ts`,
`common/calculators/cash-settlement.calculator.ts`,
`common/utils/money.util.ts`, `common/pipes/parse-id.pipe.ts`,
`transactions/auth/{auth.guard.ts,roles.guard.ts,roles.decorator.ts}`.

This document comes from reading the source. Nothing was run.
