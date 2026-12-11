# Frontend alignment with the transaction backend

Date: 2026-12-09. Scope: `client/src/features/paper/*` against
`server/src/modules/transactions/*`. The backend is the source of truth.

## 1. Files modified

- `modules/paper-level/distributor-transfer/types/distributor-transfer.types.ts`
- `modules/paper-level/distributor-transfer/api/distributor-transfer.api.ts`
- `modules/paper-level/distributor-transfer/mutations/useGenerateDistributorTransfer.ts`
- `modules/paper-level/distributor-transfer/pages/DistributorTransferPage.tsx`
- `modules/paper-level/distributor-transfer/components/DistributorTransferToolbar.tsx`
- `modules/sheet-level/orders/types/orders.types.ts`
- `modules/sheet-level/orders/api/orders.api.ts`
- `modules/sheet-level/orders/mutations/useRepriceOrders.ts` (new)
- `modules/sheet-level/orders/components/OrdersRepricePanel.tsx` (new)
- `modules/sheet-level/orders/components/index.ts`
- `modules/sheet-level/orders/pages/OrdersPage.tsx`
- `types/paper.types.ts`
- `test/paper.scenario.module-contract.spec.ts` (new)
- `test/paper.scenario.ui-components.spec.tsx` (old backfill expectation)
- `client/src/features/admin/audit/pages/AuditPage.tsx` (dependent label map)

## 2. Modules aligned

| Backend module | Frontend feature | Result |
|---|---|---|
| `distributor-transfer` | `paper-level/distributor-transfer` | Fixed |
| `orders` | `sheet-level/orders` | Fixed (reprice added) |
| `paper` | `features/paper` core | Fixed (audit actions) |
| `collections`, `client-trays`, `vehicle-allocation`, `purchase`, `dairy-trays`, `cash-settlement`, `workflow` | matching features | Inspected; contracts, tokens, workflow flags and gating already match. |

## 3. API changes

- `POST /api/distributor-transfer/:paperId/generate` now sends the required
  body `{ expectedUpdatedAt }`. The backend rejects a missing token with 400 and
  a stale one with 409.
- `GET /api/distributor-transfer/:paperId` type now includes
  `distributorTransferUpdatedAt` and `paper.status` is `OrderPaperStatus` (was
  `string`).
- `POST /api/orders/paper/:paperId/reprice` added: `{ reason, dryRun? }` →
  lines checked/changed, totals and per-client differences.

## 4. Business logic changes

- Distributor transfer generation is offered only while the paper is
  `REOPENED`, which is the only status where the backend allows it. The screen
  explains why the button is off otherwise.
- The response of a generation replaces the cached view (new token included);
  no extra GET.
- Order reprice is ADMIN-only and `REOPENED`-only, with a required reason. A
  real change reloads every open order sheet because the backend moves their
  tokens; a dry run writes nothing.
- The paper audit action union now lists `ORDER_REPRICED`,
  `PURCHASE_RATES_RECALCULATED` and `PURCHASE_TRAYS_REEVALUATED`, as in the
  Prisma enum.
- The backfill test now follows the backend rule: an admin may create any
  missing past sale date, also when today's paper exists.

## 5. UI changes

- Distributor Transfer: "Generate Transfers" is disabled outside `REOPENED`,
  with a hint; it carries the loaded token.
- Orders: new "Reprice delivered lines" admin panel with reason, "Preview
  changes" (dry run) and "Apply reprice", and a result summary by client. It is
  disabled while the sheet has unsaved edits.
- Audit page: labels and tints for the three new actions.

## 6. Data synchronization

- Generate success writes the returned view into the
  `["distributor-transfer", paperId]` cache entry.
- A changed reprice invalidates `["orders", "sheet"]` so open sheets reload
  their quantities, amounts and tokens.
- Dry runs and no-op reprices invalidate nothing.

## 7. Verification

- `npx vitest run src/features/paper`: 14 files, 251 passed, 2 todo.
- `npx eslint` on every changed file: exit 0.
- `npx tsc --noEmit`: no error in any changed file. Two errors remain in
  `client/src/features/admin/index.ts` (`./pages` missing) and
  `client/src/app/router/routes.tsx` (`AdminWorkspace` not exported); both files
  are untouched by this work.
- `npx vite build`: fails on that same missing `./pages` import, before the
  application code is bundled.

## 8. Remaining issues

- The production build is blocked by the incomplete admin feature
  (`features/admin/pages` and `AdminWorkspace` do not exist). This is outside
  the transaction scope and was not changed.
- The UI was not run in a browser; the new panel and gating are checked by
  types, lint and tests only.
- Backend behaviour was read from source, DTOs, builders, services and the
  business-decision files. No backend server, database or end-to-end request
  was used.

## 9. Second pass (final check)

Every controller under `server/src/modules/transactions` was compared again with
its frontend module, field by field: paths, HTTP methods, roles, DTO fields and
response keys.

Checked and unchanged (already aligned):

- **Paper**: all 26 routes, roles, tokens and the audit action list.
- **Orders**: sheet GET, items, products, night/morning save, add/remove product,
  reprice. Frontend night gate `DRAFT` and morning gate `NIGHT_SUBMITTED` /
  `REOPENED` match `PAPER_STATUS_DESCRIPTOR.editable`.
- **Collections**: grid, night/morning/admin saves for milk and non-milk; the
  `permissions` flags match the backend workflow builder.
- **Client trays**: GET, save and reconcile-inactive (ADMIN panel only).
- **Dairy trays**: GET, save, reconcile-inactive (ADMIN panel only), range
  recalculation. Save token is always a string, as the type says.
- **Vehicle allocation**: GET with `session`, save, reconcile. Write response
  keys match.
- **Purchase**: GET, save (delete / purge / reevaluate), sign-off. Save response
  keys match.
- **Cash settlement**: GET and the four saves. The save response is the screen
  view plus `success` and `changed`, as typed.
- **Distributor transfer**: GET, generate with the mandatory token, REOPENED
  only.

One gap found and fixed:

- `purchase/types/purchase.types.ts`: `RecalculatePurchaseRatesResponse` now
  carries every field the backend returns (`dryRun`, `entriesChanged`,
  `totals`, `distributors`), and the payload type accepts the optional
  `dryRun`. The UI still sends no `dryRun`; the admin panel uses the live run.

Minor, no action taken:

- `ordersApi.getSheetItems` has no caller and no response type (the endpoint
  returns raw rows). It is not used, so it cannot drift from a screen.

Verification: `npx vitest run` on the purchase module and `src/features/paper/test`
= 8 files, 156 passed, 2 todo, exit 0. ESLint on the changed file exit 0.
`npx tsc --noEmit` still reports only the two admin errors above.


## 10. Pricing and GST pass (2026-12-11)

Source of truth: `server/PRICING_AND_GST_BUSINESS_DECISION.md` (PG-n),
`ORDERS_BUSINESS_DECISION.md` OD-9.9 to OD-9.13, `PURCHASE_BUSINESS_DECISION.md`
PD-82 to PD-86 and `HISTORICAL_INTEGRITY_BUSINESS_DECISION.md` HI-8.

Changed:

- `features/masters/products/types/products.types.ts`: `is_gst_inclusive` removed
  from `Product` and `CreateProductRequest` (PG-4: the column no longer exists).
- `features/masters/products/schema/products.schema.ts`: `is_gst_inclusive`
  removed; `gst_percentage` maximum raised from 5 to 28 (PG-9).
- `features/masters/products/components/ProductModal.tsx`: "GST Inclusive"
  toggle removed, input `max` 28 and placeholder `0-28%` (PG-4, PG-9).
- `features/masters/products/components/ProductsTable.tsx` and
  `ProductConfigurationView.tsx`: no inclusive marker or suffix (PG-4).
- `features/paper/modules/sheet-level/orders/types/orders.types.ts`:
  `is_gst_inclusive` removed from `AvailableOrderProduct`.
- `features/paper/modules/paper-level/purchase/types/purchase.types.ts`: flags
  documented as `taxExclusive: false`, `gstApplied: true`; `purchaseRate` is
  the basic rate and `purchaseAmount` the total including GST (PD-82, PD-84).
- `PurchaseToolbar.tsx` / `PurchasePage.tsx`: the tax-exclusive note is
  replaced by "Amounts and totals include GST"; the prop is `gstApplied`.
- `PurchaseGrid.tsx`: the cell tooltip labels are "Rate, basic" and
  "Amount, incl. GST" (PD-84); the grid still shows backend values only.
- `purchase/test/purchase-ui.harness.tsx`: fixture flags set to the backend
  values (false / true).

Not changed, because the frontend never calculates money: the order grid, the
order bill amounts, the purchase amounts and the totals all come from the API.

Verification: `npx tsc --noEmit` exit 0; `npx vitest run src/features/paper
src/features/masters/products` = 14 files, 251 passed, 2 todo, exit 0. The UI
was not viewed in a browser.