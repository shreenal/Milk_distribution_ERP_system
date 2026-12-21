# Orders: RULES

Scope: `modules/transactions/orders/`. If code and this file disagree, this file wins. If it is silent, STOP and ask.
A behavior change needs a new or amended rule ID, approved by the business owner, before code changes. IDs are stable (code comments and test titles cite them).
Not repeated here: global rules (token, atomic saves, audit, no-operation, errors) in `/AGENTS.md`; billing formula in `line-billing.util.ts` (PG-1); status matrix in `PAPER_STATUS_DESCRIPTOR`; messages in `orders.constants.ts`.

## Phases

- OD-2.2 Night `ordered_qty` is editable only in DRAFT, and never again, even after reopen. Reopen never re-runs the night or allocation plan.
- OD-2.3 / 7.7 / 7.11 REOPENED = delivery corrections on existing lines only. Positive delivered for a pair with no line = 400 for the whole request (nothing saved). Explicit 0 with no line = no-op.
- OD-7.6 A NIGHT_SUBMITTED morning save may create a line (explicit delivered > 0, no line). Plain INSERT, never upsert, so a locked night qty cannot be overwritten. ordered 0, night rate null, night bill 0. Same live checks, supplier resolution and frozen config as night. Key collision = 409.
- OD-3.4 Grid and tray basis show ordered qty / night bill in DRAFT and in NIGHT_SUBMITTED until the first processed morning save sets `order_morning_entry_saved_at`. After that, and in every later status, delivered qty / final bill (blank delivered = 0) (CT-6.5).
- OD-13.6 (accepted risk, do not "fix") The first morning save may cover only some lines. The grid flips and unsent lines count as 0 until saved. The frontend sends every line; the server does not enforce it.

## Input

- OD-5.1 / B8 `null` and `""` in a submitted cell = explicit 0. Omitted field or entry = no operation. 0 on a pair with no line creates nothing and needs no supplier or rate. 0 on an existing line = cancellation (OD-6.10).
- OD-5.4 Qty is in ORDER UNITS (crates, boxes), never litres or kg; price comes from the line's pricing quantity.
- OD-5.2 / 5.3 Qty is a JSON number 0..10000 with at most 2 decimals; rejected, never rounded. For negatives only the 400 is binding, not the text.
- OD-5.6 Duplicates are checked only among entries with an explicit qty (a blank plus an explicit entry for one pair is allowed).
- OD-5.7 / 6.3 Precision, range and duplicate checks run BEFORE the transaction, so they win over a stale token. Inside: sheet (404), status (400), token (409), entry validation, work.
- OD-5.8 No price, rate, GST or amount field exists on any request. Unknown fields = 400.
- OD-14.2 A client or product id that does not exist inside an entry = 400, not 404.

## Night save

- OD-6.5 Existing line: update or cancel allowed even if the client/product was since deactivated or moved. Only existence is checked; a positive qty still needs a rate. New line (no line, qty > 0): all live checks (client active, in THIS sheet's group, authorized for the category; product active and available). Why: a deactivated product must stay cancellable, because it cannot be removed until its qty is 0 (OD-11.3). Morning saves follow the same split (OD-7.3).
- OD-6.6 A product is available on a sheet if default, explicitly added, or has a line for ANY client on the sheet. Active catalog membership alone is not enough.
- OD-12.8 "Processed" = an entry on an existing line (any explicit qty, even equal to the stored one) or a new line with qty > 0. Nothing processed: token, morning flag, tray recalculation and propagation untouched, but a stale token is still 409. Re-saving identical values on an existing line IS a change.
- OD-6.10 Cancel (explicit 0, existing line): ordered 0, night bill 0, delivered 0, final taxable/GST/bill 0. Final rate = the stored night rate (never re-resolved; 0 if none). Final GST % = product's current. Night rate itself untouched. No rate lookup.
- OD-6.11 Raising a zeroed line above 0 clears delivered and every final field.
- OD-6.13 Tray recalculation runs in the same transaction; its failure, including a return above balance (409, CT-6.6), rolls back the whole save. Quantities are summed per client + tray type + category, then rounded once (CT-6.4). REOPENED corrections also queue a forward cascade (CT-10.2).
- OD-6.15 An empty night sheet is not a scenario Orders supports. Build nothing for it here.

## Supplier (new lines only)

- OD-8.1 / 8.2 Employees never choose a supplier. Candidates: the client's category primary (priority 0; only if allowed by an active procurement rule for brand + category + group, and its distributor is active) plus allowed distributors in the group + product priority table. Walk by ascending priority; tie = primary first, then lowest distributor id. Pick the first with an ACTIVE product link. Not primary = `resolved_via_fallback` true + warning log (OD-8.4 / 8.5 / 8.8). An inactive distributor is never selected for a new line; existing lines keep theirs.
- OD-8.3 / 8.7 No primary for the category = 400; fallback never substitutes. Client category authorization is checked BEFORE supplier resolution; fallback never makes an ineligible client or unavailable product orderable. The "Missing supplier" guard is not API-reachable; keep it.
- OD-8.6 / 8.9 Existing lines reuse the stored link and `supplier_distributor_id`. Allocation, purchase, transfer and `/items` read the stored supplier, never the link. A link's distributor and product never change (only `is_active`); a used wrong link is deactivated and replaced.
- OD-10.3 One line per (sheet, client, link) AND per (sheet, client, product). One client cannot hold a product from two distributors on a sheet. A race on either key = 409 "Another save changed this sheet...".

## Frozen line fields

- OD-10.1 / 10.4 / 10.5 Frozen at creation: product link, supplier distributor, tray type (null = no rule matched then; never re-resolved), units_per_order_unit, pricing_quantity, pricing_unit, owner distributor, `resolved_via_fallback`, `product_label`, `order_unit_name`. The upsert's conflict-update list excludes them (OD-6.12). A DB trigger rejects UPDATE of them (HI-7c) [UNVERIFIED: trigger migration not read].
- OD-10.2 Not frozen: ordered qty (until night submit), night rate and bill (recomputed per positive save), delivered and final fields (subject to OD-9.6).

## Pricing

- OD-9.1 / 9.8 Rate = client's active rate for the link valid on the sale date, else the distributor `selling_rate`, else none. Validity uses the Asia/Kolkata calendar day of each stored instant (from <= sale date; to empty or >= sale date). Overlaps are legal; latest `effective_from` wins. All rates are basic (PG-2).
- OD-9.4 No resolvable rate = the whole request fails. Rate NOT required for: omitted entries, 0 on no line, 0 on an existing line (OD-6.10), delivered 0 on a previously cancelled line (OD-7.12).
- OD-9.2 / 9.7 Night bill = total incl. GST (no night taxable/GST columns), using the product's CURRENT GST % on every night save. Night GST is deliberately not frozen.
- OD-9.6 / 7.8 Morning reuses the line's stored final rate and GST % when (REOPENED, or NIGHT_SUBMITTED with the morning flag set) AND the line has final rate, final GST % and delivered > 0. The FIRST morning save of a sheet prices live. A line previously 0 or never billed re-resolves the rate live, but a stored final GST % is kept on REOPENED / flagged papers. Accepted: a master rate change after the first morning save reaches a line only through reprice.
- OD-7.12 "Previously cancelled" = ordered 0 AND a stored night rate (a morning-created line never has one). Delivered 0 on such a line: no rate lookup, final fields 0, final rate and GST % unchanged.
- OD-9.5 No manual price override, ever.
- OD-7.4 / 7.5 Over-delivery is allowed. Delivered above 150% of ordered (ordered > 0) is allowed and only logs a warning, once per changed value. Never blocks, never logged at submit.

## Reads

- OD-3.1 / 3.2 Rows: every active, in-group, authorized client, plus any client with a line on the sheet even if since deactivated or moved. Columns: active default or explicitly added products, plus any product billed on the sheet even if since deactivated. A finalized paper must not change with catalog edits.
- OD-3.7 A MILK product has no packaging type (single packaging); the Milk grid has no packaging level. Two active MILK products differing only by packaging would collide.
- OD-3.6 `workflow.editable` does not say WHICH edit is allowed; the frontend uses `status`.
- OD-4.1 `GET /products` is a catalog; it does not exclude products already on the sheet (the selector hides them, OD-4.4).
- OD-4.2 / B6 `/items` returns six rate and bill fields as 0 for non-ADMIN. The grid and reports keep amounts for EMPLOYEE on purpose. Do not mask them.

## Product add / remove (DRAFT only)

- OD-11.1 Adding does not check suitability for any client; that happens when a client is ordered. Adding a default product is allowed and harmless.
- OD-11.3 Remove is refused for default products (even if deactivated) and while any client has ordered qty > 0. It deletes the explicit link and all zeroed lines; 400 only if neither existed. Both add and remove use the shared token (OD-11.4). DELETE sends the token as `?expectedUpdatedAt=`, with the literal text `null` meaning explicit null (OD-12.7).

## Gates and reprice

- OD-13.1 / 13.2 / 13.3 Night submit needs at least one line with ordered > 0. Morning submit needs at least one line, and every line a non-null delivered qty. Blank grid cells never matter (OD-13.5); exemptions live in Paper (PA-6.5, 7.5).
- OD-7.14 (C6, renumbered from OD-17.7 before commit) The morning save audit row logs only processed lines (existing line or new line with delivered > 0), as the night save does; it never logs unprocessed zero entries.
- OD-17.1 to 17.6 Reprice (ADMIN, REOPENED only, `dryRun` writes nothing): re-prices every line with delivered > 0 at the sale-date rate, using the line's STORED GST % and frozen pricing_quantity. Night rate/bill, quantities and zero lines untouched. All or nothing: one missing rate = 400 listing all. Real run advances each touched sheet's token and writes one `ORDER_REPRICED` audit row. Excludes no-operation sheets (F-13). No other module needs propagation.

## Known limits (accepted, do not "fix")

OD-1.3 no per-group scoping. OD-12.9 lost-response retry = 409. OD-6.2 timeout = 409. OD-15.8 OPEN: a 0 rate is accepted and bills 0. OD-15.9 OPEN: per-line GST rounding not yet checked against a real dairy invoice (PG V-1).

## Frontend contract (specs: `orders.scenario.ui.spec.tsx`)

OD-4.4 selector hides existing products. OD-7.13 REOPENED locks cells with no line. OD-12.10 reload and clear edits on every "sheet changed" 409, keep edits on the timeout 409; no refetch on focus or reconnect.

Retired and moved IDs are listed in `docs/refactor/orders.CUTLOG.md` and `PARKED_RULES.md` (delete both once the owner signs off).
