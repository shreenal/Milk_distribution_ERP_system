# Orders Module: Business Decisions (Source of Truth)

**Scope:** `modules/transactions/orders/` only (controller, service, repository, builder, DTOs, `services/*`, constants).
**Purpose:** Binding business requirements. A reviewer or developer must NOT infer, assume, or "improve" behavior that is not written here. If code and this file disagree, this file wins. If this file is silent, STOP and ask. See Section 15 (Open Items).
**Rule for changes:** Any behavior change requires a new or amended decision ID below, approved by the business owner, before code changes.

Decision IDs (`OD-n`) are stable. Cite them in code comments, PRs and reviews.

**Pricing and GST (2026-12-10):** the single billing rule for orders and purchases, and the removal of the inclusive/exclusive switch, are defined in `PRICING_AND_GST_BUSINESS_DECISION.md` (PG-n). In this file see OD-9.9 to OD-9.13.

---

## 0. Glossary

| Term              | Meaning                                                                                                                                                                                 |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Order paper       | One per business day. Holds one sheet per delivery group.                                                                                                                               |
| Sheet             | One delivery group's order grid for that day (`order_sheet`).                                                                                                                           |
| Grid              | Milk grid and Non-Milk grid. Rows are clients, columns are products.                                                                                                                    |
| Line / order line | A saved row in `order_sheet_items` for one client + one product on one sheet.                                                                                                           |
| Night entry       | `ordered_qty`, what the client requested.                                                                                                                                               |
| Morning entry     | `delivered_qty`, what was actually delivered.                                                                                                                                           |
| Sale date         | Order date + 1 day. Rates are resolved as of this date.                                                                                                                                 |
| Primary supplier  | Client's supplier for the product's category (`master_client_category`).                                                                                                                |
| Fallback supplier | Distributor listed in the product-priority table for this group + product.                                                                                                              |
| Product link      | Distributor + product record that carries rates (`master_product_link`). Its distributor and product never change after creation; only `is_active` may change (OD-8.9).                 |
| Frozen field      | Value captured when a line is created and never changed by later saves.                                                                                                                 |
| Frozen supplier   | `order_sheet_items.supplier_distributor_id`: the distributor chosen when the line was created. Every reader uses it; none derives the supplier from the product link (OD-8.9, OD-10.1). |
| Concurrency token | `order_sheet.order_items_updated_at`, exposed as `itemsUpdatedAt` / sent as `expectedUpdatedAt`.                                                                                        |
| Sparse entry      | The grid does not require a value in every cell. Blank means no entry.                                                                                                                  |
| Explicit quantity | A quantity actually supplied as a number (including 0).                                                                                                                                 |

---

## 1. Access and Roles

**OD-1.1** All Orders endpoints require login (JWT) and the `EMPLOYEE` role. `ADMIN` also passes via the role hierarchy. No Orders endpoint is admin-only.

**OD-1.2** Night-save and morning-save are throttled to 60 requests per minute per user. Other endpoints use the global limit.

**OD-1.3 No per-group scoping (binding, as implemented).** Any employee (and any admin) may read and edit the sheet of any group. There is no per-group or per-sheet authorization in Orders. _(Q3.)_

---

## 2. Workflow: what can be done at each paper status

**OD-2.1 Status matrix (binding):**

| Paper status      | View sheet | Add/remove product | Night save (ordered) | Morning save (delivered) |
| ----------------- | ---------- | ------------------ | -------------------- | ------------------------ |
| DRAFT             | Yes        | Yes                | Yes                  | No                       |
| NIGHT_SUBMITTED   | Yes        | No                 | No                   | Yes                      |
| MORNING_SUBMITTED | Yes        | No                 | No                   | No                       |
| FINALIZED         | Yes        | No                 | No                   | No                       |
| REOPENED          | Yes        | No                 | No                   | Yes (delivery only)      |

**OD-2.2 Night order is permanently immutable after night submission.** Original ordered quantities are locked once the paper leaves DRAFT. Reopening NEVER allows changing them. _(Former decisions 8 and 10, unchanged.)_

**OD-2.3 Reopen allows delivery corrections only.** It never permits editing night quantities, never creates new order lines (OD-7.6, OD-7.11), and never re-runs or recalculates the historical night plan.

**OD-2.4** Error messages for wrong status: night save outside DRAFT returns `Cannot edit night entries when paper is <STATUS>. Allowed status: DRAFT`. Morning save outside NIGHT_SUBMITTED/REOPENED returns `Cannot edit morning entries when paper is <STATUS>. Allowed statuses: NIGHT_SUBMITTED, REOPENED`. Both are HTTP 400.

---

## 3. Sheet View (`GET /orders/sheet/:sheetId`)

**OD-3.1 Every eligible client appears as a row even with no order.** _(KEEP.)_ Eligible means: belongs to the sheet's group, is active, and is authorized for that category. Clients who already have lines on this sheet in that category also appear, even if since deactivated or moved. A blank row is normal.

**OD-3.2 Visible product columns.** A product is shown if it is active AND (marked `show_by_default` OR explicitly added to this sheet). Any product already billed on the sheet is also shown even if later deactivated or reclassified. Reason: a finalized paper must never change because of later catalog edits. Existing lines for such products stay editable while the paper is in DRAFT (OD-6.5b).

**OD-3.3 Ordering.** Products: display order (blank last), then brand name. Clients: name ascending.

**OD-3.4 What quantities/bills the grid displays:**

- DRAFT: ordered quantities and night bill amounts.
- NIGHT_SUBMITTED before any morning save: still ordered quantities and night bills (the delivery screen is pre-filled with ordered values; they are NOT yet stored as delivered).
- NIGHT_SUBMITTED after a morning save, MORNING_SUBMITTED, FINALIZED, REOPENED: delivered quantities and final bill amounts (blank delivered displays as 0).

**OD-3.5 Bill amount per row** is the sum of that client's line bills within the grid. Totals are the client count and the total bill amount.

**OD-3.6** The response includes `itemsUpdatedAt` (the concurrency token) and a workflow block. `workflow.editable` is true in DRAFT, NIGHT_SUBMITTED and REOPENED. It does NOT say which kind of edit is allowed. The frontend must use `status`.

**OD-3.7** Column hierarchy: Brand → Product Group → Product Type → size label. Only the Non-Milk grid adds the Packaging Type level. Each product column's field name is `product_<productId>`. Documented assumption (D7): Milk products do not differ by packaging type, so the Milk grid deliberately has no Packaging Type level. Two active Milk products that differ only by packaging type would render identical column labels, so the catalog must not contain such products. The Milk hierarchy must not be changed without a new decision.Business confirmation: Milk products come in a single packaging and therefore carry no packaging type. A MILK product must not be given a packaging type; two such products would render identical column labels. The Milk hierarchy must not be changed without a new decision.

---

## 4. Other Read Endpoints

**OD-4.1 `GET /orders/products?category=`** returns all active products in the category. `category` is required and must be `MILK` or `NON_MILK` (else 400). It does NOT exclude products already on the sheet. It is a catalog, not a "still addable" list.

**OD-4.2 `GET /orders/sheet/:sheetId/items`** returns raw line items (client, product, distributor). No workflow block and no totals. Sheet not found returns 404. The line's frozen supplier is returned as `supplier_distributor`, next to the unchanged nested `product_link`.

**OD-4.3 Sheet id format.** URL ids must be digits only, 1 to 2147483647. Otherwise 400 `Invalid id`. This holds for every endpoint of every module: `StrictParamValidationPipe` (the global pipe) no longer converts a primitive URL parameter, so `1.0`, `1e3` and `0x10` are 400 everywhere, not only on Paper (`RawParam`). `007` is read as 7.

**OD-4.4 Product selector hides products already on the sheet (UI, binding).** The frontend's "Add product" selector lists only products that are not already a column of the sheet. The endpoint itself is unchanged (OD-4.1). _(Q9.)_

---

## 5. Input Validation Rules (all quantities)

**OD-5.1 Sparse entry (binding).**

- `null`, blank (`""`), omitted = **no entry / no operation**. The cell is untouched.
- `0` = an explicitly entered zero and keeps its business meaning (OD-6.x, OD-7.x).
- Null/blank/omitted must NEVER: be converted to 0, create a line, trigger supplier resolution, require a rate, trigger billing, or be read as cancellation.
- Only entries with an explicit numeric quantity are processed.
- For an existing line, omitted/null means "unchanged". Existing values stay as they are (partial save). Nothing is deleted or zeroed by omission.

**OD-5.2 Precision (binding, all products, both phases).** Ordered and delivered quantities may have **at most 2 decimal places**. `5`, `5.5`, `5.25`, `5.00` are valid. `5.255` is **rejected** with `Invalid quantity: <n>. Quantity must be specified to at most 2 decimal places.` Values are NEVER silently rounded. Tray vs non-tray products make no difference.

**OD-5.3 Range and type.** Quantity is a JSON number from 0 to 10000 (ordered and delivered). Strings (`"5"`), NaN, Infinity and negatives are rejected with HTTP 400. A negative value is rejected by request validation (the standard validation message for the quantity field); the service-level `<field> cannot be negative` message is a safety net that the API does not normally reach. Only the 400 status is binding, not the wording. _(Q6.)_

**OD-5.4 Units.** The quantity is in **order units** (e.g. crates), not litres or kg. Price is derived from the line's pricing quantity (Section 9).

**OD-5.5 Request shape.** `entries` must have 1 to 5000 items. `clientId` and `productId` are integers 1 to 2147483647. Unknown extra fields are rejected (400).

**OD-5.6 Duplicates.** The same client + product more than once in one request is rejected: `Duplicate entries found: ...`. Duplicates are checked among entries that carry an explicit quantity.

**OD-5.7 Validation order.** Precision and range checks run BEFORE the database transaction starts, so a malformed request never touches data.

**OD-5.8 No price input.** There is no price or rate field on any Orders request. Unknown fields are rejected.

---

## 6. Night Save (`POST /orders/sheet/:sheetId/night-save`)

Body: `{ entries: [{ clientId, productId, orderedQty? }], expectedUpdatedAt }`

**OD-6.1 Allowed only in DRAFT** (OD-2.1).

**OD-6.2 Atomic.** The whole request is one serializable transaction. If any entry fails, nothing is saved and the concurrency token is also rolled back. On a database serialization conflict the system makes at most 3 total attempts (1 initial attempt + 2 retries), then returns 409 `Your request conflicted with another update and could not be completed. Please retry.` A transaction that exceeds its time limit (10 s) saves nothing and also returns 409 `The request took too long and nothing was saved. Please retry.` This is accepted as is; it is not a production blocker and is revisited only if real papers approach the limit. _(Q4.)_

**OD-6.3 Concurrency check first (within the transaction).** After confirming the sheet exists and the paper status allows the operation, the concurrency token is checked (OD-12) before transactional entry validation, supplier resolution, rate resolution, or mutation. Request-shape validation, duplicate-entry validation, and quantity precision/range checks (OD-5.2, OD-5.3, OD-5.6, OD-5.7) occur before the transaction. Therefore, these pre-transaction validation errors may be returned before a stale-token conflict. Within the transaction, a stale token returns 409 before transactional entry validation, even if the request would otherwise be a no-op.

**OD-6.4 Nothing processed = true no-op.** If no entry is actually processed (all blank/null/omitted, or only explicit 0 on non-existent lines), the request changes no data and does NOT advance the token. The status check and the token check still run first (a stale token is still 409). On a match the response is success with the current, unchanged `itemsUpdatedAt`. See OD-12.8.

**OD-6.5 Per-entry validation: new lines vs existing lines (binding).**

- **(a) All entries with an explicit quantity (including 0):** the client and product must exist, and the precision/range rules (OD-5) apply.
- **(b) Existing line** (this client + product already has a line on this sheet): it may be updated or set to 0 (OD-6.9, OD-6.10) EVEN IF the client has since been deactivated or moved to another group, or the product has been deactivated or is no longer a default. Active-client, group-membership, category-authorization and active-product checks are NOT applied. The supplier, product link and all frozen fields never change (OD-8.6, OD-10). The product must still be available on the sheet, which an existing line satisfies by definition (OD-6.6 clause c). A positive quantity still requires a resolvable rate (OD-9.4). Reason: a deactivated product or client must remain cancellable so a DRAFT sheet is never stranded (a product cannot be removed until its ordered quantities are 0, OD-11.3).
- **(c) New line** (no existing line and explicit quantity > 0): ALL live checks apply: client is active and belongs to THIS sheet's group; product is active; client is authorized for the product's category (e.g. `Client "X" is not authorized to purchase MILK products`); product is available on this sheet (OD-6.6).
- **(d) Explicit 0 with no existing line:** creates nothing and is a no-op (OD-6.8, OD-12.8). Only (a) applies.

**OD-6.6 Product must exist on the sheet before it can be ordered (binding).** The product must be (a) a default product (`show_by_default`), OR (b) explicitly added to this sheet, OR (c) already have a line on this sheet **for any client** (a line for any client makes the product available for every eligible client). A product that merely exists and is active in the global catalog is NOT sufficient. Availability is only one gate: when creating a new line, client activity, group membership, category authorization, supplier resolution and pricing are still validated independently (OD-6.5c, Sections 8 and 9). Clause (c) is what keeps existing lines editable after the product is deactivated or stops being a default (OD-6.5b). This check applies to every processed entry (existing-line updates and new lines). Failure is 400 `Product <id> is not available on this sheet. Add it to the sheet before ordering it.`

**OD-6.7 New line, quantity > 0.** Create a line. Resolve the supplier (Section 8), resolve a rate (Section 9), freeze the line (Section 10), compute the night bill (Section 9.2).

**OD-6.8 New line, explicit 0.** Create nothing. No supplier or rate needed. Never create zero-valued lines because a cell is merely visible. This is a no-op and does not by itself advance the token (OD-12.8).

**OD-6.9 Existing line, positive quantity.** Update the ordered quantity, night rate and night bill. Supplier, tray type, order-unit config, owner and fallback flag stay frozen. Delivered/final fields are not touched.

**OD-6.10 Existing line, explicit 0 (cancellation).**

- Ordered quantity = 0, night bill = 0.
- Delivered quantity = 0 and final taxable/GST/bill = 0 are set immediately, so morning does not require re-entry.
- Final rate = the line's **stored night rate**, left as is and NOT re-resolved from the rate tables (0 if the line has no stored night rate). The cancellation does not change the stored night rate itself. Final GST % = the product's current value (the inclusive flag no longer exists, OD-9.10). Morning handling of such a line: OD-7.12.

**OD-6.11 Raising a zeroed line back above 0.** Delivered quantity and all final fields (rate, GST %, GST amount, taxable, bill) are cleared to empty so nothing stale survives. The line must be delivered afresh.

**OD-6.12 Persistence.** Bulk upsert in chunks of 1000 keyed on (sheet, client, product link). Fields frozen at creation are never overwritten; `supplier_distributor_id` is written on insert only and is not in the conflict-update list.

**OD-6.13 Side effect.** After saving, client-tray recalculation for the sheet runs in the same transaction (outside Orders scope). Its failure rolls back the order save. This includes a return-discrepancy conflict (409, CT-6.6): if the changed quantities would leave a stored client-tray return above its balance, on this sheet or on any later sheet of the group, in every paper status (CT-10.2), the whole order save is refused. On a REOPENED paper a forward cascade is also queued. Tray quantities are calculated by Client Trays (CT-6.4): quantities of all order lines for the same client + tray type + category are summed first and rounded once, half-up, not rounded line by line (e.g. three lines of 0.4 crates total 1.2 and give 1 tray). Orders work must not change this.

**OD-6.14 Response** `{ success: true, message, itemsUpdatedAt }` where `itemsUpdatedAt` is the NEW token (OD-12.4).

**OD-6.15 Night submission rule (not changed).** An empty night sheet is not a valid business scenario and is outside the normal workflow. No extra behavior may be built to support it _in Orders_. (Amendment, PA-17: a route with genuinely no business that day is marked no-operation at Paper level; Orders itself builds nothing for it and is unchanged.) The existing submit-time validator (at least one line with quantity > 0 per sheet) stays as is. It is a sheet-level check on actual order lines. Blank cells are fine.

---

## 7. Morning Save (`POST /orders/sheet/:sheetId/morning-save`)

Body: `{ entries: [{ clientId, productId, deliveredQty? }], expectedUpdatedAt }`

**OD-7.1 Allowed only in NIGHT_SUBMITTED or REOPENED.** In NIGHT_SUBMITTED a morning save may update existing lines AND create new lines. In REOPENED it may only correct delivery on existing lines (OD-7.11).

**OD-7.2 Atomic, same transaction/retry rules as OD-6.2.** After sheet existence and workflow-state checks, the token is checked before transactional entry validation and mutation. Pre-transaction request-shape, duplicate-entry, and quantity precision/range validation follow OD-5.2, OD-5.3, OD-5.6 and OD-5.7. Nothing processed = true no-op (OD-6.4, OD-12.8): the current token is returned unchanged.

**OD-7.3 Existing line.** Existence of client and product is verified. Active status, group membership and category authorization are NOT re-enforced, because the order already exists and the client may have changed since. Negative and precision rules apply (OD-5).

**OD-7.4 Over-delivery is allowed.** Delivered may exceed ordered. There is no hard maximum relative to ordered. _(KEEP.)_

**OD-7.5 Over-delivery above 150% of ordered is a warning only.** During morning save, when a line's delivered quantity exceeds 150% of its ordered quantity, an informational warning is logged. It is logged only when the delivered value changes (a re-save with an unchanged value does not log again) and it is NOT logged again at morning submission. It never blocks the save or submission and needs no approval. It applies only where ordered > 0 (a morning-created line has ordered = 0, so it is not subject to this check). _(KEEP.)_ **Confirmed log only (Q12):** no flag, audit record or response field is added, and the log line may repeat if the save is retried.

**OD-7.6 Morning may create new order lines, in NIGHT_SUBMITTED only (binding).** If the paper is NIGHT_SUBMITTED, and a valid client/product has **no existing line**, and an **explicit positive** delivered quantity is submitted, the system creates the line. This is NOT permitted when the paper is REOPENED (OD-7.11). The following rules apply:

- **Live validation as for night:** client active, in this sheet's group, authorized for the category; product active; product available on this sheet (OD-6.6).
- **Supplier** resolved exactly as night (Section 8).
- **Frozen config** captured exactly as night (OD-10.1): product link, tray type, units per order unit, pricing quantity and unit, owner distributor, fallback flag.
- **Pricing and GST:** live rate as of sale date and the product's current GST %. The rate is mandatory (OD-9.4).
- **Quantities:** `ordered_qty = 0`, `night_selling_rate = null`, `night_bill_amount = 0` (no customer night order exists). `delivered_qty` = submitted value.
- **Final billing** is computed with the same formula as every other final bill (OD-9.9).
- **Insert only.** Morning creation uses a plain INSERT, never an upsert, so a morning save can NEVER overwrite a locked night quantity. A uniqueness collision returns 409 (OD-6.12).
- Same transaction, same token, same tray-recalculation side effect.

**OD-7.7 Explicit 0 with no existing line creates nothing** and is a no-op. Blank/null never creates a line (OD-5.1).

**OD-7.8 Pricing source on morning save:**

- **Normal (non-reopened, or reopened line not yet validly billed):** live rate as of sale date (client rate, else distributor rate) plus the product's current GST %. Missing rate fails the save: `No rate configured for client X product Y`. Exception: OD-7.12.
- **Reopened, or NIGHT_SUBMITTED after a first morning save, and line already billed with actual delivery (> 0):** original final rate and GST % are retained (OD-9.6).

**OD-7.9 Side effects only on real work.** The "morning entry saved" flag (which flips the grid from ordered to delivered display) and tray recalculation run only if at least one entry was actually processed (an existing line updated or a new line created). An all-blank or all-zero-without-line request does not flip the grid view, advance the token, or run tray recalculation (OD-12.8).

**OD-7.10 Response** `{ success: true, message, itemsUpdatedAt }`.

**OD-7.11 REOPENED never creates lines (binding).** On a REOPENED paper, a morning save may only correct delivered quantities on lines that already exist. An explicit positive delivered quantity for a client/product with no existing line is rejected (400): `New order lines cannot be created while the paper is REOPENED. Reopened sheets allow delivery corrections to existing lines only.` The whole request fails and nothing is saved. An explicit `0` with no existing line remains a harmless no-op (OD-7.7). This is checked before any supplier or pricing work.

**OD-7.12 Cancelled lines need no live rate on morning save (binding).** A line is _previously cancelled_ when its ordered quantity is 0 and it has a stored night rate (cancellation per OD-6.10 keeps the night rate; a morning-created line never has one). If a morning save sets such a line's delivered quantity to explicit `0`, no live rate is looked up or required. The save succeeds with delivered quantity 0, final taxable amount, GST amount and bill amount 0, and the line's existing final rate and GST % (set by OD-6.10) unchanged. If a positive delivered quantity is entered for a cancelled line (NIGHT_SUBMITTED or REOPENED), the normal pricing rules apply (OD-7.8, OD-9.4). The exception applies only to previously cancelled lines, not to other lines whose quantity merely happens to be 0; those follow OD-7.8 / OD-9.6.

**OD-7.13 Reopened grid locks cells without a line (UI, binding).** On a REOPENED paper the frontend makes a product cell editable only when the client already has a line for that product. The server rule OD-7.11 is unchanged and still rejects any attempt to create a line. _(Q10.)_

---

## 8. Supplier Resolution (night and morning-created lines)

**OD-8.1 Automatic.** Employees never choose a supplier. The system resolves it. _(KEEP.)_

**OD-8.2 Algorithm (binding, evaluated per client + product for NEW lines only):**

1. Find the client's **primary supplier** for the product's category. If the client has none, the order is rejected (OD-8.3).
2. Find distributors **allowed to supply** the product's brand + category + product group (active procurement rules held by an ACTIVE distributor; an inactive distributor is never eligible, OD-8.8). If none: `No eligible distributor found for product <id> in group <g>`.
3. Build the candidate list: the primary supplier (priority 0) if it is in the allowed set, plus any distributor that is in the allowed set AND listed as a fallback for this group + product (its configured priority number).
4. If the candidate list is empty: `No eligible supplier (primary or fallback) can supply product <p> for client <c> in group <g>`.
5. Walk candidates in ascending priority. Ties are broken deterministically: the primary supplier first, then the lowest distributor id. Choose the **first with an active product link** for the product. _(Q8.)_
6. If nobody has an active link: `No product link found for any eligible distributor for product <p> in group <g>`.

**OD-8.3 A client with no primary supplier for the category cannot order that category (binding).** A client is eligible for a category only through its category record (`master_client_category`), which carries a required primary supplier (OD-15.3). If none exists the order is rejected with HTTP 400 `Missing <CATEGORY> supplier for client <id>`, before any fallback is considered. Fallback suppliers (OD-8.2, OD-8.4) apply only when the primary EXISTS but cannot supply the product: it is not an allowed supplier (OD-8.5) or has no active product link. A fallback never substitutes for a missing primary (OD-8.7). Otherwise an order is rejected only when no eligible supplier (primary or fallback) can supply the product.

**OD-8.4 Fallback flag.** If the chosen supplier is not the primary (because the primary is not an allowed supplier or has no active product link), the line is flagged `resolved_via_fallback = true` and a warning is logged.

**OD-8.5 A primary not in the procurement rules is silently skipped** (it is simply not a candidate). The same applies to a primary distributor that is inactive (OD-8.8).

**OD-8.6 Supplier is frozen per line (binding).** After a line exists, supplier/link changes in master data NEVER move that line. Subsequent saves reuse the line's stored product link and its stored supplier (`supplier_distributor_id`). Vehicle Allocation, Purchase, Distributor Transfer and the line listing read that stored supplier, never the product link. One client cannot hold the same product from two distributors on one sheet. _(KEEP.)_

**OD-8.7 Fallback never bypasses eligibility (binding).** Client and category authorization (OD-6.5c) is checked BEFORE supplier resolution. Supplier fallback only chooses WHO supplies an order that is already eligible. It can never make an unauthorized, inactive, or wrong-group client orderable, and it can never make an unavailable product orderable.

**OD-8.8 Inactive distributors are never selected for new lines (binding).** A distributor with `is_active = false` is not an eligible supplier for a NEW line (night-created or morning-created), even if its procurement rules and product links are still active. It is skipped like any other non-allowed distributor (OD-8.5): an inactive primary falls through to the fallback candidates (flagging `resolved_via_fallback`, OD-8.4); if no active distributor can supply, the errors of OD-8.2 apply. EXISTING lines keep their originally assigned supplier and product link (OD-8.6, OD-10.1) regardless of later deactivation.

**OD-8.9 A product link's distributor and product never change (binding).** After a `master_product_link` is created, only `is_active` may change. `PATCH /product-links/:id` accepts only `is_active`; any other field is rejected with 400. A wrong link that is not used by any line, entry or rate is deleted (deleting a used link is refused, 409, because every foreign key to it is Restrict). A wrong link that is already used is deactivated and the correct distributor + product pair is created; the unique (distributor, product) key only blocks the identical pair. Consequences to know: an inactive link makes an admin rate recalculation of a REOPENED paper fail (PD-24), and stored allocations on a deactivated link are removed (VA-6.5). Master data must not change while a paper is being worked on.

**OD-8.10 A client category's supplier keeps an active procurement rule (binding).** A procurement rule cannot be deleted, deactivated, or moved to another distributor or category if that would leave an active client's category supplier with no active procurement rule for that category (409, listing up to 10 client names and the total). Change those clients' supplier first, or keep another active rule for that distributor and category. Changing only a rule's brand or product group is not checked. Operating rule: master data is still not changed while a paper is being worked on (OD-8.9).A distributor cannot be deactivated while any active client uses it as a category supplier (409). Change those clients' supplier first.

**OD-8.11 A client category with open work cannot be removed (binding, new, M-11; needs owner approval).** `DELETE /client-categories/:clientId/:category` is refused (409) while the client has order lines or collections of that category on a paper that is not FINALIZED, as the group-move rule does (OD-10.9). The check and the delete are one transaction (OD-10.12). Finalized history is unaffected: lines carry their own frozen supplier and statements read the lines.
---

## 9. Pricing, GST and Billing

**OD-9.1 Rate resolution (as of sale date, Asia/Kolkata business dates) (binding).** The sale date is a calendar date in the business timezone `Asia/Kolkata`. Validity is evaluated on calendar dates, not instants: each rate's stored effective-from / effective-to timestamp (a UTC instant) is read as the Asia/Kolkata calendar date it falls on. A rate is valid on the sale date when its effective-from date is on or before the sale date AND its effective-to is empty or its effective-to date is on or after the sale date.

1. Client's own active rate for the product link that is valid on the sale date. If several qualify, the latest effective-from wins.
2. Else the distributor's default selling rate for the product link, same validity rule.
3. Else none.
   _Example, sale date 11 Oct: effective-from 11 Oct 10:00 IST is valid; effective-from 12 Oct 00:30 IST is not; effective-to 10 Oct 23:59 IST is not valid; effective-to 11 Oct 00:00 IST is valid._
   Every rate resolved here is a BASIC (GST-exclusive) rate (OD-9.11).

**OD-9.2 Night bill includes GST (binding).** The night bill uses the product's GST configuration and the SAME formula and rounding as the final bill (single shared implementation, `FinalBillingService`; `NightBillingService` delegates to it). `night_bill_amount` stores the **final amount (GST included)**. There are no separate night taxable/GST columns. Night and morning must never implement different GST rules. The formula is OD-9.9.

**OD-9.3 Formulas (exact decimal arithmetic, 2-decimal half-up rounding).** **SUPERSEDED by OD-9.9 (2026-12-10):** the GST-exclusive / GST-inclusive switch is removed, and GST is no longer derived as (rounded final - rounded taxable). The text below is kept for history and has no force. Billed quantity = quantity (≤ 2 dp) × the line's frozen `pricing_quantity`.

- **GST-exclusive:** taxable = billed qty × rate. GST = taxable × GST%. Final = taxable + GST.
  _Example: qty 10, rate ₹100, 18% → taxable 1000, GST 180, final 1180._
- **GST-inclusive:** final = billed qty × rate. Taxable = final ÷ (1 + GST%). GST = final − taxable.
  _Example: qty 10, rate ₹118, 18% → final 1180, taxable 1000, GST 180._
- GST amount is always (rounded final − rounded taxable), so the three numbers always reconcile.
- Night example: crate with pricing quantity 12, rate ₹56 per litre, 10 crates, 0% GST → 10 × 12 × 56 = ₹6,720.

**OD-9.4 Missing rate fails the save (binding).** If a required rate cannot be resolved, the entire save fails and nothing is saved. Night: `No active rate found for product <id> on date <date>`. Morning: `No rate configured for client X product Y`. A rate is required for: any night entry with quantity > 0, and any morning entry that is processed under live pricing. A rate is NOT required for blank/null entries, nor for explicit 0 on a non-existent line. An explicit 0 on an existing line never looks up or requires a rate (OD-6.10): the line's stored night rate is kept as is. On morning save, a delivered quantity of 0 on a previously cancelled line likewise requires no rate (OD-7.12).

**OD-9.5 No manual price override (binding).** Employees cannot enter, change or override prices, rates, GST or amounts. All pricing is backend-controlled. _(KEEP.)_

**OD-9.6 Already-billed lines keep original pricing (binding, changed).** If a line already has a final rate, final GST % and a delivered quantity > 0, correcting the delivered quantity reuses the stored final rate and GST %. It must not reprice with today's configuration. This applies on a REOPENED sheet, and also on a NIGHT_SUBMITTED sheet once a morning save has stored delivered quantities (the morning-entry-saved flag is set). The latter covers a paper an admin reverted from MORNING_SUBMITTED (PA-18) and repeated morning saves before submission. The FIRST morning save on a sheet still prices at live rates, because the flag is set only after it. A line that was previously zero or never billed is priced at live rates, with one exception (amended, H5): if the line already carries a final GST % (set by a cancellation, OD-6.10, or by an earlier delivered 0) and the paper is REOPENED or has its morning-entry-saved flag, that stored GST % is kept, never today's product value. Only the rate is re-resolved (and rate history is protected, OD-10.8). _(Q2.)_ _(2026-12-10: the inclusive flag no longer exists, OD-9.10; GST % stays frozen on the line as before.)_

**OD-9.7 Night GST freezing (as implemented).** Night GST uses the product's CURRENT GST % each time the night line is saved. It is not frozen at night (no additional columns). This is the approved, binding behavior (OD-15.1 resolved): night GST must not be frozen.

**OD-9.8 Overlapping rate ranges (binding, documented, M-11).** Rate rows of one client + link, or of one link, may overlap. The row with the latest `effective_from` that is valid on the sale date wins, for client rates and for distributor rates (OD-9.1, PD-26). Overlap is therefore deterministic, not an error. Corrections are made by closing the old row (`effective_to`) or adding a later one.

**OD-9.9 Billing formula (binding, new, 2026-12-10; supersedes OD-9.3).** One rule for every night bill, final bill and reprice, identical to purchases (`PRICING_AND_GST_BUSINESS_DECISION.md` PG-1): `qty = round2(quantity)`; `taxable = round2(qty × pricing_quantity × basic_rate)`; `gst = round2(taxable × gst_percentage / 100)`; `total = taxable + gst`. Rounding is ROUND_HALF_UP, once per line, on taxable and on gst separately. `total` is the exact sum, so taxable + gst always equals total, with no paisa difference. The former derivation of GST as round(total) - round(taxable) is removed. `pricing_quantity` is the line's frozen value. The total is stored as `night_bill_amount` (night, OD-9.2) and `final_bill_amount` (final), with `final_taxable_amount` and `final_gst_amount` beside it. _Example: Buffalo Ghee 1L PP, basic rate 658.58, pricing quantity 10, 1 box, GST 5% → taxable 6585.80, GST 329.29, total 6915.09. More examples: PG section 4._

**OD-9.10 No inclusive/exclusive switch (binding, new, 2026-12-10).** `master_product.is_gst_inclusive` and `order_sheet_items.final_gst_inclusive` no longer exist. Every line is billed by OD-9.9. The rule that GST % is frozen on the line is kept without the flag: `final_gst_percentage` is kept after the first morning save and on reopen, and is never re-read when an admin reprices a paper (OD-17.2); the night bill uses the product's current GST %, as before (OD-9.7). A cancellation (OD-6.10) stores the product's current GST %. (PG-4, PG-6, HI-8.)

**OD-9.11 All stored rates are basic rates (binding, new, 2026-12-10).** `distributor_product_rate.selling_rate` (retail basic), `master_client_rate_product.selling_rate` (client-specific basic override, still wins over the distributor selling rate when effective, OD-9.1) and, on the purchase side, `distributor_product_rate.purchase_rate` (wholesale basic) are GST-exclusive. Nobody enters a GST-inclusive rate. MRP is the shops' concern and is never stored or billed. (PG-2, PG-5.)

**OD-9.12 Maximum GST % is 28 (binding, new, 2026-12-10).** `MAX_GST_PERCENTAGE` (`products.constants.ts`) is raised from 5 to 28 so that the slabs 0, 5, 12, 18 and 28 can be used. The product GST field stays 0 to the maximum, with 2 decimals. GST is still not effective-dated: one % per product, and a change affects only lines that have not yet frozen it. Known limitations: no HSN code, no cess, no wholesale/retail tier tables (the two rate columns of `distributor_product_rate` are the wholesale and retail basic rates). (PG-9, PG-13.) Resolves OD-15.7.

**OD-9.13 Database invariant (binding, new, 2026-12-10).** `chk_osi_bill` on `order_sheet_items`: when `final_bill_amount` is not null, `final_bill_amount = final_taxable_amount + final_gst_amount`. A violation is a 409 (HI-6). Also `chk_mp_gst` on `master_product`: 0 <= `gst_percentage` <= 100. (PG-10, HI-7e.)

---

## 10. Frozen Line Configuration

**OD-10.1 Frozen at line creation (night or morning-created) and never changed by later saves:** product link, supplier distributor (`supplier_distributor_id`, the distributor resolved by OD-8.2), tray type, units per order unit, pricing quantity, pricing unit, owner distributor (client's owner at creation), `resolved_via_fallback`.

**OD-10.4 Line labels are frozen (binding).** An order line stores `product_label` (brand, group, type, packaging and size as named when the line was created) and `order_unit_name`. Both are written on insert only and are never in the conflict-update list (OD-6.12). The same applies to purchase entries (`product_label`, PD-81). The client statement, the day report and the purchase screens print these frozen values, never the live catalog (RP-2, RP-4). Client and distributor names remain live by design: they identify a party, not what was bought. Every other name printed on a report is covered by HI-1 (`HISTORICAL_INTEGRITY_BUSINESS_DECISION.md`).

**OD-10.5 Tray type is never re-resolved (binding).** The tray type of a line (and of a purchase entry, PD-33) is decided at creation. `tray_type_id = null` means "no rule matched then". No ledger calculation consults tray rules afterwards. A rule added later affects new lines only; the admin tray re-evaluation (PD-34) is the only way to re-apply rules to existing purchase entries.

**OD-10.6 A used product cannot change what it is (binding, amended).** Once a product appears in any order line, sheet-product link, vehicle allocation, allocation anomaly, purchase entry or distributor transfer, its `product_group_id`, `product_type_id`, `packaging_type_id`, `packaging_size`, `packaging_unit` **and `product_order_unit_id`** can no longer be changed (409). Create a new product and deactivate the old one. Brand was already locked. GST, `show_by_default`, `display_order` and `is_active` remain editable and only affect new work. Reason for the amendment: allocation, purchase and transfer quantities are in the product's order unit and carry no unit snapshot, so re-pointing a used product, even when only FINALIZED papers use it, would restate old quantities in a new unit. This replaces the former rule that blocked the change only while a paper that is not FINALIZED used the product.

**OD-10.7 A used group cannot change category (binding).** The category of a product is read through its group. While any product of the group is in a transaction (as in OD-10.6), the group's category cannot change (409), in addition to the existing procurement-rule check. Together with OD-10.6 the category of any used product is immutable, so Orders, Allocation, Purchase and the tray ledgers cannot be reclassified retroactively.

**OD-10.8 Rate history is protected (binding).** A client or distributor rate row cannot be created, edited (amount, dates, active flag) or deleted if the change could alter the resolved rate on the sale date of a paper that is MORNING_SUBMITTED or FINALIZED (409, listing up to 5 papers). The check is conservative: it may refuse a harmless edit, never allow a harmful one. Changing only `effective_to` checks only the days between the old and new end. DRAFT, NIGHT_SUBMITTED and REOPENED papers are not protected: pricing is still open, or an admin reopened the paper on purpose to correct it (PD-23). To fix a wrong rate of a completed paper: reopen (or revert) it, edit the rate, then reprice (OD-17) and, for purchase, recalculate (PD-23). For distributor rates the check extends one day past the row's last effective day (PREVIOUS_DAY brands, PD-67). A late rate for a past period should be entered as a bounded row (for example 10 Jan to 18 Jan) so that only the papers of that period have to be reopened. A rate row's `client_id` and `product_link_id` never change; replace the row instead.

**OD-10.9 A client with trays outstanding cannot change group (binding).** Tray balances are kept per group. Changing `delivery_group_id` is refused (409) while the client's latest stored closing balance in the current group is non-zero for any tray type and category.

**OD-10.10 A used order unit's conversion cannot change (binding).** Once any product that uses a product_order_unit appears in an order line or purchase entry, the unit's units_per_order_unit, pricing_quantity, pricing_unit and order_unit_type_id can no longer be changed (409). Create a new order unit and point the products to it. Order units that no transaction has used remain editable. Deleting a used order unit is already refused by its foreign key.

**OD-10.11 Tray rules and tray type status agree (binding).** A tray type cannot be deactivated while an active tray rule points to it (409), and an active tray rule cannot be created or pointed at an inactive tray type (400). Retire a tray type by deactivating or repointing its rules first (CT-10.8), then deactivating it.

**OD-10.12 A rule guard and its write are one transaction (binding, new).** Where a master-data change is refused because of how the data is used, the check and the write run in the same serializable transaction: product group category (OD-10.7), order unit conversion (OD-10.10), product type brand, tray type brand and colour (OD-10.15), product update (OD-10.6), client group move (OD-10.9) and the client and distributor rate guards (OD-10.8, via `assertChangeAllowed(..., tx)`). A paper moving to MORNING_SUBMITTED between the check and the write now fails one of the two with a retryable 409.Deletes need no such guard because the foreign keys involved are Restrict (HI-2; four optional history-bearing keys were corrected from SET NULL in this version). The tray rule, procurement rule, transfer rule and distributor guards (OD-10.11, OD-8.10) now also run as one transaction, and every read they depend on goes through that transaction (HI-3). Master data should still not change while a paper is being worked on (OD-8.9).

**OD-10.2 Not frozen:** ordered quantity (until night submit), night rate and night bill (recomputed on each positive night save; a cancellation keeps the stored night rate, OD-6.10), delivered quantity and final fields (recomputed on morning saves, subject to OD-9.6).

**OD-10.3 Uniqueness.** One line per (sheet, client, product link) AND one per (sheet, client, product). A client cannot have two lines for the same product on one sheet.

**OD-10.14 Product configuration status prices the way Orders does (binding, new).** `GET /products/:id/configuration` evaluates rates on an IST calendar day with the rule of OD-9.1 (effective-from before the next IST midnight, effective-to empty or on or after the IST day). Distributor rates are date-checked too: a link whose only rate has expired counts as missing. With no `asOf`, the day is the ordering paper's sale date (tomorrow, IST), because that is the day an order placed now is priced on. `asOf` accepts a date or an instant and is read as its IST calendar day. A missing client rate is still reported as an issue but does not change the status, since Orders falls back to the distributor rate.

**OD-10.15 A used tray type cannot change brand or colour (binding, new).** The client and dairy tray ledgers show the tray type's brand and colour with no snapshot of their own. Once a tray type appears in any order line, purchase entry, client tray ledger row or dairy tray ledger row, its brand and colour cannot change (409). Create a new tray type and deactivate the old one (OD-10.11). Description and `is_active` stay editable.

**OD-10.16 Rate changes are audited (binding, new, H-3).** Creating, editing or deleting a client rate or a distributor rate writes one `change_audit_log` row in the same transaction (entity `master_client_rate_product` or `distributor_product_rate`, the acting user, `CREATE` / `UPDATE` / `DELETE`, and the row before and after). Together with the rate guard (OD-10.8) this answers who changed a price and what it was.
---

## 11. Product Add / Remove (DRAFT only)

**OD-11.1 Suitability is NOT validated when adding a product (binding).** Adding a product does NOT check whether it suits every client on the route. Suitability (client authorization, supplier, link, rate) is validated when the employee attempts to order that product for a specific client. _(KEEP.)_

**OD-11.2 Add (`POST /orders/sheet/:sheetId/products`)**, body `{ productId, expectedUpdatedAt }`. Order of checks: sheet exists (404) → paper is DRAFT → **concurrency token check (OD-12)** → product not already explicitly added (`Product already exists in this sheet`) → product exists and is active → link created. Returns the refreshed sheet (including the new `itemsUpdatedAt`). Adding a product that is already default is allowed and harmless.

**OD-11.3 Remove (`DELETE /orders/sheet/:sheetId/products/:productId?expectedUpdatedAt=`)**. Order of checks: sheet exists (404) → DRAFT → **token check (OD-12)** → product exists → **default products can never be removed** (`Default products cannot be removed`) → blocked if any client has ordered quantity > 0 (`Cannot remove a product that already has ordered quantities. Set quantities to 0 first.`) → the explicit-add link (if one exists) and all leftover (zeroed) lines for that product on this sheet are deleted → if neither a link nor any line existed, `Product not found in this sheet` (400). A non-default product that was once a default or was never explicitly added can therefore be removed once no client has ordered quantity > 0. Default products can never be removed, even if deactivated. Returns the refreshed sheet.

**OD-11.4 Add and remove participate in the order-items concurrency token (binding).** They use the same `expectedUpdatedAt` / `itemsUpdatedAt` check as saves. A stale token returns the standard 409 conflict. _(KEEP.)_

**OD-11.5 Status-error wording for add and remove (binding).** Add outside DRAFT: 400 `Products can only be added while the paper is in DRAFT`. Remove outside DRAFT: 400 `Products can only be removed while the paper is in DRAFT`. _(Q14.)_

---

## 12. Concurrency Token

**OD-12.1** The sheet's `order_items_updated_at` is the token. It is returned on sheet load and on every save/add/remove response path.

**OD-12.2 Matching.** A request must send the last token it saw. On a brand-new sheet whose token is empty, send explicit `null` (never omit the field, see OD-12.7). A mismatch returns 409 `Order data has changed since you last loaded it. Please refresh and re-apply your changes before saving again.`

**OD-12.3 Shared token.** Night save, morning save, add product and remove product all use the same token. A change by any of them makes the others stale.

**OD-12.4 Save responses return the new token (binding).** Night-save and morning-save return `itemsUpdatedAt`: the newly generated token when data changed, or the unchanged current token for a no-op save (OD-12.8). The frontend replaces its local token with it and can save again WITHOUT reloading. Add/remove return the full sheet, which includes the new token. A stale token must still produce the 409 conflict.

**OD-12.5 Rollback.** The token is updated inside the same transaction as the data. If the save fails, the token is rolled back with it.

**OD-12.6 Malformed token.** An unparseable date returns 400 `Invalid expectedUpdatedAt`.

**OD-12.7 Omission is invalid; explicit `null` only for the initial mutation (binding).** `expectedUpdatedAt` is REQUIRED on every mutating endpoint (night-save, morning-save, add product, remove product).

- **Omitted → always 400**, on every endpoint. It is never treated as `null` and never defaulted.
- **Explicit `null`** is permitted only for the first mutation on a sheet whose token is still empty. If a token already exists, `null` produces the normal 409 stale-data conflict.
- **A value** must be ISO-8601 and equal the current token, else 409 (or 400 if malformed, OD-12.6).
- **JSON bodies (night-save, morning-save, add product):** send `"expectedUpdatedAt": null` for an explicit null. The `ExpectedUpdatedAt` decorator skips validation only for `null`, and the DTOs do NOT use `@IsOptional()`, so an omitted field fails DTO validation (`expectedUpdatedAt should not be null or undefined`).
- **Query string (remove product):** a query string cannot carry a JSON null, so explicit null is the literal text `expectedUpdatedAt=null`. The controller converts exactly the string `null` into a null token before calling the service. Any other value is parsed as a date (unparseable → 400 `Invalid expectedUpdatedAt`; parseable but different from the current token → 409). A missing `expectedUpdatedAt` parameter returns 400 `expectedUpdatedAt is required. Send the last itemsUpdatedAt, or the literal "null" if the sheet has never been saved.`
- Do not change this contract without a new decision.

**OD-12.8 No-op saves never advance the token (binding).** For night-save and morning-save:

1. The supplied token is compared with the current token FIRST. A mismatch is 409 even if the request would otherwise be a no-op.
2. A request is a no-op when no entry is processed. Processed means an entry that targets an existing line (any explicit quantity, including 0) or creates a new line (explicit quantity > 0). Not processed: blank/null/omitted entries, and explicit 0 for a client/product with no line.
3. On a no-op with a matching token: respond success with the CURRENT `itemsUpdatedAt` (null if the sheet has never been saved). Do not update the token, do not set the morning-entry-saved flag, do not run tray recalculation or any dependency propagation.
4. Only a request that processes at least one entry advances the token (once per request), inside the same transaction as the data change.
5. Any save that targets an existing line counts as a data change even if the submitted values equal the stored ones, because the line is rewritten and its `updated_at` changes. Employees should send only cells they changed.
   Reason: an empty or meaningless request must not invalidate another editor's valid token.

**OD-12.9 Lost response (binding, as implemented).** If a save succeeded but its response never reached the client, a retry with the old token returns 409. There is no idempotency key and an identical payload is not recognised as already applied. The user reloads and re-checks. _(Q5.)_

**OD-12.10 Token format and frontend reload (binding).** A token value must be ISO-8601. Any parseable ISO-8601 string is accepted (a full timestamp is what the API returns); a well-formed value that differs from the current token is 409, an unparseable one is 400. _(Q7.)_ After a save fails with a 409 meaning the sheet changed (stale token, unique-key race, or exhausted serialization retry) the frontend discards the user's unsaved edits and reloads the sheet. A "took too long, nothing was saved" 409 keeps the edits. The sheet query is not refetched on window focus or on reconnect, so the token cannot change under unsaved edits. _(Q11, Q13.)_

---

## 13. Submission and Finalization Gates (validators owned by Orders)

**OD-13.1 Night submit.** Every sheet must have at least one line with ordered quantity > 0: `No orders entered for sheet "<group>". Please enter at least one order before submitting.` The check operates on actual lines. Blank cells are fine. Employees need not enter zeros. _(Amendment, PA-17.2: a sheet an employee marked no-operation at Paper level is exempt from this check.)_

**OD-13.2 Morning submit: empty sheet is rejected (binding; a sheet with no line that is marked no-operation, or of a deactivated group, is exempt, PA-7.5).** A sheet with NO order lines fails: `No order lines exist for sheet "<group>". A sheet with no orders cannot be submitted.`

**OD-13.3 Morning submit: completeness.** Every existing line must have a delivered quantity (not null): `Delivered quantity missing for: <product codes>`. Morning submission operates on actual order lines. It does NOT require zeros for clients/products with no line.

**OD-13.4 Sanity.** Negative delivered quantities block (`Negative quantities not allowed`). Over-delivery above 150% is only a warning, logged at morning save and never at submission (OD-7.5).

**OD-13.5 Empty grid ≠ empty sheet.** An individual blank client row or product cell is normal. A sheet is "empty" only when it has zero order lines.

**OD-13.6 First-morning-save practical rule.** Before the first morning save, the grid shows ordered quantities pre-filled but they are not stored as delivered. Because morning submit requires every line to have a delivered value, the frontend must send a delivered quantity for EVERY existing line on the first morning save. (Previously cancelled lines already hold delivered quantity 0 from OD-6.10; sending 0 for them needs no rate, OD-7.12.) **Confirmed (Q1):** the server accepts a first morning save that covers only some lines and does not enforce this. A direct API client that sends a subset flips the grid and the tray basis to delivered, and the unsent lines count as 0 until they are saved.

---

## 14. HTTP Status Conventions

**OD-14.1 Sheet not found is 404 everywhere** (sheet view, items, add product, remove product, night save, morning save). _(Previously 400 in some endpoints.)_

| Situation                                                                                                                                              | Status    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| Format/validation errors, wrong paper status, business rule rejection (precision, product not on sheet, no supplier, no rate, no line to remove, etc.) | 400       |
| Sheet not found                                                                                                                                        | 404       |
| Stale token, serialization retry exhausted, unique-constraint race, client-tray return discrepancy (OD-6.13, CT-6.6)                                   | 409       |
| Not authenticated / lacks role                                                                                                                         | 401 / 403 |
| Throttled                                                                                                                                              | 429       |

**OD-14.2** Client or product not found inside an entry is 400 (`Client with ID X not found`, `Product with ID X not found`).

---

## 15. Open Items and Resolved Items

Two items were open (OD-15.7, OD-15.8); OD-15.7 is now resolved, so one is open (OD-15.8). A new ambiguity must be recorded here and decided before any code change.

**OD-15.1 RESOLVED.** Night GST is NOT frozen. It uses the product's current GST % on each night save (OD-9.7). (ID retained so references stay stable.)

**OD-15.2 RESOLVED.** Morning-created lines are allowed in NIGHT_SUBMITTED only and are rejected on REOPENED. See OD-7.6 and OD-7.11. (ID retained so references stay stable.)

**OD-15.3 RESOLVED.** A client is eligible for a category only if it has a category record with a primary supplier. A client without one cannot order that category, and fallback never bypasses this (OD-8.3, OD-8.7). Because the primary supplier is a required column, this state is not normally reachable; the `Missing <CATEGORY> supplier` rejection is kept as a guard. (ID retained so references stay stable.)

**OD-15.5 RESOLVED (Q1 to Q14).** Decided by the business owner: partial first morning save accepted (OD-13.6); original pricing kept after the first morning save (OD-9.6); no per-group scoping (OD-1.3); timeout 409 left as is (OD-6.2); lost-response retry accepted as 409 (OD-12.9); negative-quantity wording not binding (OD-5.3); token format (OD-12.10); deterministic supplier ties (OD-8.2); selector hides existing products (OD-4.4); reopened grid locks no-line cells (OD-7.13); reload on every "sheet changed" 409 (OD-12.10); over-delivery warning log only (OD-7.5); no refetch on focus or reconnect (OD-12.10); add/remove messages documented below (OD-11.5).

**OD-15.4 RESOLVED.** Only the night total including GST is stored; no separate night taxable/GST amounts are persisted (OD-9.2). (ID retained so references stay stable.)

**OD-15.6 RESOLVED.** Editing a used product link could silently move the supplier of old lines in everything computed live (allocation and purchase requirements, distributor transfers). Decided: the supplier is stored on the line (OD-10.1) and link identity is frozen (OD-8.9). Existing rows were backfilled from their link; the dummy papers present at migration time were deleted first.

**OD-15.7 RESOLVED (2026-12-10).** `MAX_GST_PERCENTAGE` was 5 (`products.constants.ts`), so a product with 12% or 18% GST could not be created. Decided: raised to 28 so that the slabs 0, 5, 12, 18 and 28 can be used (OD-9.12, PG-9). Original question: decide whether 5 is the business limit or a placeholder; the value is one constant.

**OD-15.8 OPEN (M-11).** A client rate, distributor rate or purchase rate of 0 is accepted (`@Min(0)`), and a 0 rate produces a 0 bill without warning. Decide whether 0 is a legitimate free-goods rate or must be rejected (minimum 0.01).

**OD-15.9 OPEN (2026-12-10).** Verification of per-line GST rounding (OD-9.9) against a real dairy invoice. It is believed to match, but has not been checked. If the dairy rounds GST per invoice instead of per line, a one-time adjustment is needed. The owner will supply a sample invoice. See `PRICING_AND_GST_BUSINESS_DECISION.md` V-1 and PD open item O-11.
---

## 16. Change Log (this version)

| ID                                                              | Type                             | Summary                                                                                                                                                                    |
| --------------------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OD-5.2                                                          | Changed                          | 2-decimal maximum for all quantities, rejected not rounded                                                                                                                 |
| OD-6.6                                                          | Changed                          | Product must be default/added/already on sheet before ordering                                                                                                             |
| OD-8.3                                                          | Changed                          | A client with no primary supplier for the category cannot order it (rejected). Fallbacks apply only when a primary exists but cannot supply the product                    |
| OD-9.2                                                          | Changed                          | GST included in the night bill, one shared formula                                                                                                                         |
| OD-13.2                                                         | Changed                          | Empty sheet blocked at morning submission                                                                                                                                  |
| OD-7.6 / 7.11                                                   | Changed                          | Morning may create new lines (insert-only, fully frozen), in NIGHT_SUBMITTED only. REOPENED allows delivery corrections to existing lines and rejects new lines            |
| OD-11.4                                                         | Changed                          | Add/remove product use the concurrency token                                                                                                                               |
| OD-12.4                                                         | Changed                          | Save responses return the new `itemsUpdatedAt`                                                                                                                             |
| OD-14.1                                                         | Changed                          | Sheet not found = 404 everywhere                                                                                                                                           |
| OD-6.5 / 3.2 / 6.6                                              | Changed                          | Live eligibility checks apply only to NEW lines. Existing lines stay updatable/cancellable after client or product deactivation or group change                            |
| OD-6.4 / 7.2 / 12.8                                             | Changed                          | No-op saves return the current token unchanged. Stale token still 409. No token advance, morning flag or tray recalculation                                                |
| OD-8.7 / 15.3                                                   | Clarified                        | Fallback never bypasses authorization. OD-15.3 resolved: no primary supplier means not eligible (see OD-8.3)                                                               |
| OD-6.10 / 9.4 / 10.2                                            | Changed                          | Cancelling a line keeps its stored night rate (never re-resolved; 0 if none stored). An explicit 0 on an existing line never needs a rate                                  |
| OD-12.7                                                         | Clarified                        | Controller converts exact `null` query string to a null token                                                                                                              |
| OD-12.7                                                         | Changed                          | Omitted `expectedUpdatedAt` is always 400 (including remove product); explicit `null` only for the first mutation; remove product sends literal `null` in the query string |
| OD-5.1                                                          | Clarified                        | Sparse entry: null/blank/omitted = no operation; explicit 0 keeps its meaning                                                                                              |
| OD-3.1, 11.1, 2.2, 2.3, 7.4, 7.5, 8.1, 8.6, 9.4, 9.5, 9.6, 6.15 | Kept                             | Existing behavior confirmed as business rules                                                                                                                              |
| OD-6.2                                                          | Clarified                        | Max 3 total attempts (1 initial + 2 retries), then 409 (D1)                                                                                                                |
| OD-9.6 / 7.8                                                    | Changed                          | Original pricing also kept in NIGHT_SUBMITTED after the first morning save (Q2)                                                                                            |
| OD-8.2                                                          | Changed                          | Deterministic tie-break: primary first, then lowest distributor id (Q8)                                                                                                    |
| OD-1.3 / 12.9 / 12.10 / 13.6 / 5.3 / 7.5 / 11.5                 | Documented                       | Existing behavior confirmed as binding (Q1, Q3, Q5, Q6, Q7, Q12, Q14)                                                                                                      |
| OD-4.4 / 7.13 / 12.10                                           | Changed (UI)                     | Selector hides existing products; reopened grid locks no-line cells; reload on every sheet-changed 409; no refetch on focus or reconnect (Q9, Q10, Q11, Q13)               |
| OD-8.2 / 8.5 / 8.8                                              | Changed                          | Inactive distributors never selected for new lines; existing lines keep their supplier (D2)                                                                                |
| OD-7.12 / 7.8 / 9.4 / 13.6                                      | Changed                          | Delivered 0 on a previously cancelled line needs no live rate (D3)                                                                                                         |
| OD-6.6                                                          | Clarified                        | "Already has a line" means any client on the sheet; other checks stay independent (D4)                                                                                     |
| OD-11.3                                                         | Changed                          | Remove deletes link if present plus zeroed lines; error only if neither existed; defaults never removable (D5)                                                             |
| OD-9.1                                                          | Changed                          | Rate validity evaluated on Asia/Kolkata calendar dates (D6)                                                                                                                |
| OD-3.7                                                          | Documented                       | Milk grid has no packaging level by design (D7)                                                                                                                            |
| OD-7.5 / 13.4                                                   | Changed                          | Over-delivery warning logged at morning save when the value changes, not at submission (D8)                                                                                |
| OD-6.13                                                         | Changed                          | Tray rounding is aggregate-then-round (CT-6.4), replacing per-line rounding (D9). A client-tray return discrepancy (CT-6.6) refuses the order save with 409                |
| OD-9.7 / 15.1 / 15.4                                            | Resolved                         | Night GST not frozen; only the night total including GST stored (D10a/b)                                                                                                   |
| OD-8.9 / 15.6                                                   | New (code)                       | Product link distributor and product frozen after creation; only `is_active` can be patched                                                                                |
| OD-10.1 / 8.6 / 6.12                                            | Changed (code)                   | Supplier distributor stored on the line (`supplier_distributor_id`), written on insert only; all readers use it                                                            |
| OD-4.2                                                          | Changed (code)                   | `/items` adds `supplier_distributor`; shape otherwise unchanged                                                                                                            |
| OD-10.4                                                         | New (code)                       | `product_label` and `order_unit_name` frozen on the line for client statements                                                                                             |
| OD-10.5                                                         | New (code)                       | Tray type never re-resolved from live rules; null means no tray                                                                                                            |
| OD-10.6 / 10.7                                                  | New (code)                       | Used products cannot change group/type/packaging/size; used groups cannot change category                                                                                  |
| OD-10.8                                                         | New (code)                       | Rate rows cannot change pricing of MORNING_SUBMITTED / FINALIZED papers; rate row identity frozen                                                                          |
| OD-10.9                                                         | New (code)                       | Client with outstanding trays cannot change group                                                                                                                          |
| OD-9.6                                                          | Amended (code)                   | Stored final GST % and inclusive flag are kept for re-priced zero lines on reopened / post-morning-save papers                                                             |
| OD-10.8                                                         | Amended (code)                   | Distributor rate check extended by one day for PREVIOUS_DAY brands                                                                                                         |
| OD-17                                                           | New (code)                       | Admin reprice of a REOPENED paper at the rates of its sale date, with dry run, audit and per-client differences                                                            |
| OD-8.10                                                         | New (code)                       | Procurement rule change refused if it would strand an active client's category supplier                                                                                    |
| OD-10.10                                                        | New (code)                       | Used order unit's conversion frozen; replace by creating a new unit                                                                                                        |
| OD-10.8                                                         | Amended (code)                   | Distributor rate guard passes the one-day lookback on create, update and delete, as the decision already required                                                          |
| OD-4.3                                                          | Changed (code)                   | URL id strictness enforced for every module by `StrictParamValidationPipe`                                                                                                 |
| OD-10.4                                                         | Clarified                        | Statement, day report and purchase entries read the frozen labels                                                                                                          |
| OD-10.6                                                         | Amended (code)                   | Order unit joins the locked fields of a used product                                                                                                                       |
| OD-10.12                                                        | New (code)                       | Guard and write share one transaction for the master guards listed there                                                                                                   |
| OD-10.14                                                        | New (code)                       | Product configuration status uses IST days, date-checked distributor rates, ordering sale date default                                                                     |
| OD-10.15                                                        | New (code)                       | Tray type brand and colour locked once used, ledgers included                                                                                                              |
| OD-10.12                                                        | Amended (code)                   | Foreign-key statement corrected (HI-2); remaining two-step guards moved into one transaction (HI-3)                                                                        |
| OD-10.4                                                         | Clarified                        | Other report names are governed by HI-1                                                                                                                                    |
| OD-9.3                                                          | Superseded (2026-12-10)          | Inclusive/exclusive formulas and the round(total) - round(taxable) GST derivation replaced by OD-9.9                                                                       |
| OD-9.9 to OD-9.13                                               | New (2026-12-10, code + doc)     | Single billing rule (round once per line, total = taxable + GST), no inclusive switch, all stored rates are basic, MAX_GST_PERCENTAGE 28, `chk_osi_bill` / `chk_mp_gst`    |
| OD-6.10 / 6.11 / 7.6 / 7.8 / 7.12 / 9.6 / 9.7 / 17.2            | Amended (2026-12-10)             | The inclusive flag is dropped from each; GST % stays frozen on the line as before                                                                                          |
| OD-15.7 / 15.9                                                  | Resolved / New open (2026-12-10) | GST maximum raised to 28; per-line rounding to be verified against a real dairy invoice                                                                                    |

---

## 17. Admin Reprice of a Reopened Paper (`POST /orders/paper/:paperId/reprice`)

Body: `{ reason, dryRun? }`

**OD-17.1 Purpose and access (binding).** Corrects the selling prices of a paper whose rate was entered late. ADMIN only (never EMPLOYEE), throttled to 5 requests per minute per user. Allowed only while the paper is REOPENED, otherwise 400 `Only a REOPENED paper can be repriced`. A missing paper is 404. `reason` is mandatory (trimmed, up to 1000 characters).

**OD-17.2 What is repriced (binding).** Every line of the paper with delivered quantity > 0, across all sheets. Each line's final rate is re-resolved with the normal rule of OD-9.1 as of the paper's sale date. Final taxable, GST and bill amounts are recomputed with the shared formula (OD-9.9), the line's frozen `pricing_quantity`, and the line's STORED final GST % (the product's current value is used only if the line has none; GST % is never re-read otherwise, OD-9.10). Not touched: quantities, night rate and night bill (the record of what was quoted), zero-delivered lines, supplier, link and every other frozen field.

**OD-17.3 All or nothing (binding).** If any line has no resolvable rate the request fails with 400 `Reprice failed. Nothing was changed`, listing every client / product with no rate. A line whose rate and bill amount come out unchanged is not written.

**OD-17.4 Dry run (binding).** With `dryRun: true` the same calculation runs and is reported, and nothing is written, no token moves and no audit entry is created.

**OD-17.5 Effects of a real run (binding).** In one serializable transaction: the concurrency token (OD-12) of every sheet that had a changed line advances, so open screens go stale; changed lines are updated; one audit entry `ORDER_REPRICED` is written to the paper audit log with the reason, user, totals, per-client totals and every changed line (old and new rate and amount). If nothing changes, nothing is written. No other module is affected: quantities are unchanged, so client trays, allocation, purchase quantities and transfers need no propagation. Collections are not adjusted (they are recorded separately from billed amounts).

**OD-17.6 Response (binding).** `{ success, dryRun, changed, paperId, saleDate, linesChecked, linesChanged, totals { oldAmount, newAmount, difference }, clients[] { clientId, clientName, linesChanged, oldAmount, newAmount, difference } }`. The per-client differences are what a statement or credit / debit adjustment is based on.

**OD-17.7 Procedure for a late rate (as operated).** For a rate that should have applied from day X but was entered on day Y: (1) reopen each affected paper, earliest first; (2) add the rate as a row with `effective_from` X and `effective_to` the day before the rate was entered (so only the papers of that period are involved), plus a row from Y if it is not yet in place (OD-10.8 allows this once none of those papers is MORNING_SUBMITTED or FINALIZED); (3) run reprice with `dryRun: true`, check, then run it for real; (4) for purchase, run the rate recalculation (PD-23), also with `dryRun` first; (5) re-finalize the papers in date order (PA-8.2). Statements already sent for the period differ from the restated ones; the per-client differences of OD-17.6 are the reconciliation.
