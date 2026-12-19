# Pricing and GST: Business Decisions (Source of Truth)

**Scope:** how every money amount of a sale (order line) and of a purchase (purchase entry) is calculated, stored and shown: rate sources, GST, rounding, freezing and the database invariants. Applies to `modules/transactions/orders/`, `modules/transactions/purchase/`, the shared billing implementation, the product master (GST %) and the reports that print these amounts. Cross-referenced from `ORDERS_BUSINESS_DECISION.md`, `PURCHASE_BUSINESS_DECISION.md`, `REPORTS_BUSINESS_DECISION.md` and `HISTORICAL_INTEGRITY_BUSINESS_DECISION.md`.
**Purpose:** Binding business requirements. If code and this file disagree, this file wins. If this file is silent, STOP and ask. See Section 8 (Limitations) and Section 9 (Open verification items).
**Rule for changes:** Any behavior change needs a new or amended decision ID, approved by the business owner, before code changes.
**Status:** approved by the business owner, 2026-12-10. Decision IDs `PG-n` are stable. Cite them in code comments, PRs and reviews.

---

## 1. Purpose and context

The business is a milk DISTRIBUTOR. It buys from dairies at wholesale and sells to shops and cafes (clients) at retail. MRP is the shops' concern: it is never stored and never billed.

Before this decision the two sides behaved differently: an order line could be billed GST-exclusive or GST-inclusive (a per-product switch), and a purchase was tax-exclusive with no GST at all. This decision replaces both with ONE billing rule, identical for orders and purchases.

## 2. Vocabulary

| Term                 | Meaning                                                                                                                                                                          |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Basic rate           | A rate WITHOUT GST. Every stored rate is a basic rate (PG-2).                                                                                                                    |
| Wholesale basic rate | What the dairy charges the distributor, before GST: `distributor_product_rate.purchase_rate`.                                                                                    |
| Retail basic rate    | What the distributor charges the client, before GST: `distributor_product_rate.selling_rate`.                                                                                    |
| Client basic rate    | A client-specific retail basic rate: `master_client_rate_product.selling_rate`.                                                                                                  |
| Pricing quantity     | `pricing_quantity`: kg or litres per order unit (per box, crate, tin), frozen on the line.                                                                                       |
| Quantity             | The quantity entered, in order units (boxes, crates).                                                                                                                            |
| Taxable amount       | The amount before GST. Stored as `final_taxable_amount` (orders) and `purchase_taxable_amount` (purchases).                                                                      |
| GST amount           | The tax on the taxable amount. Stored as `final_gst_amount` (orders) and `purchase_gst_amount` (purchases).                                                                      |
| Total                | Taxable amount plus GST amount, the amount billed. Stored as `final_bill_amount` (orders; the night bill `night_bill_amount` is also a total) and `purchase_amount` (purchases). |
| GST %                | `master_product.gst_percentage`, one figure per product, the same on the purchase side and the sale side. Frozen on the line (PG-6, PG-7).                                       |
| Round2               | Rounding to 2 decimals, ROUND_HALF_UP, exact decimal arithmetic.                                                                                                                 |

---

## 3. Decisions

**PG-1 Single billing rule (binding).** For every line, order or purchase:

- `qty = round2(quantity)`
- `taxable = round2(qty x pricing_quantity x basic_rate)`
- `gst = round2(taxable x gst_percentage / 100)`
- `total = taxable + gst`
  Rounding is ROUND_HALF_UP, once per line, on taxable and on gst separately. `total` is the exact sum of the two rounded figures, so taxable + gst always equals total, with no paisa difference. The old order code derived gst as `round(total) - round(taxable)`; that is removed. Night and morning (and purchases) use the same implementation and must never implement different GST rules (OD-9.2).

**PG-2 Every stored rate is a basic (GST-exclusive) rate (binding).**

- `distributor_product_rate.purchase_rate`: wholesale basic rate.
- `distributor_product_rate.selling_rate`: retail basic rate.
- `master_client_rate_product.selling_rate`: client-specific basic override. It still wins over the distributor selling rate when effective (PG-5).
  Nobody enters a GST-inclusive rate anywhere. The two rate columns of `distributor_product_rate` ARE the wholesale and retail basic rates; no separate wholesale/retail tier tables exist or are planned (PG-13).

**PG-3 GST % comes from the product (binding).** `master_product.gst_percentage`, the same figure for the purchase and the sale of that product. It is 0 to `MAX_GST_PERCENTAGE` (28, PG-9) with at most 2 decimals. It is not effective-dated (PG-13): one % per product, and a change affects only lines that have not yet frozen it (PG-6, PG-7). Editing GST stays allowed on a used product and only affects new work (OD-10.6).

**PG-4 The inclusive/exclusive switch is REMOVED (binding).** `master_product.is_gst_inclusive` and `order_sheet_items.final_gst_inclusive` no longer exist. There is no per-product, per-client or per-line choice between inclusive and exclusive billing. Every decision that described inclusive behaviour is rewritten or marked SUPERSEDED (OD-9.3 by OD-9.9; OD-9.6, OD-9.7, OD-6.10, OD-6.11, OD-7.6, OD-7.8, OD-7.12 and OD-17.2 reworded to drop the flag).

**PG-5 Rate sources and precedence (binding).**

- **Sale (order line):** (1) the client's own active rate for the product link, valid on the sale date, latest effective-from wins; (2) else the distributor's default `selling_rate` for the product link, same validity rule; (3) else the save FAILS (no rate, nothing saved). Dates are Asia/Kolkata calendar days (OD-9.1, OD-9.8). There is no manual price override (OD-9.5).
- **Purchase (purchase entry):** the distributor's `purchase_rate` for the entry's product link, valid on the gatepass date. The gatepass date is the sale date (policy `SAME_DAY`) or the day before it (policy `PREVIOUS_DAY`) of the brand, as IST calendar days (PD-26, PD-67). A missing rate on a new positive entry fails the save (PD-48).
  Client rates exist only on the sale side. The purchase side has no client or special rate.

**PG-6 Freeze rules, orders (binding).** The GST % of an order line is stored in `final_gst_percentage` and is kept: after the first morning save, on a REOPENED paper, and it is never re-read when the admin reprices a paper (OD-17.2). The night bill uses the product's CURRENT GST % each time the night line is saved (not frozen at night, OD-9.7), as before. A line that was previously zero or never billed is priced with the live rate and the live GST %, except the stored-GST rule of OD-9.6. The inclusive flag is no longer part of any of this (PG-4). Quantity, rate source and the other frozen line fields are unchanged (OD-10.1).

**PG-7 Freeze rules, purchases (binding).** At the FIRST save of a purchase entry the product's current GST % is frozen on the entry (`purchase_gst_percentage`) together with the rate, the pricing quantity and the label, at the same moment as today (PD-20, PD-81). Later edits of the quantity recompute taxable, gst and total with the frozen rate, the frozen GST % and the frozen pricing quantity. The admin rate recalculation of a REOPENED paper (PD-23 to PD-25) refreshes the rate, the gatepass date and the three amounts (taxable, gst, total); GST % stays frozen. Estimated amounts for unsaved cells use the product's CURRENT GST %.

**PG-8 Rounding follows the invoice, not the price sheet (binding).** The system rounds once per line (PG-1), which is how a dairy invoice is built. The dairy's price list sheet prints a per-kg Total that is itself rounded; multiplying that printed Total by the quantity differs from an invoice by a few paise. Bills therefore match the dairy invoice, not the sheet's Total column. Whether the dairy rounds GST per line or per invoice is NOT yet verified (Section 9, V-1).

**PG-9 Maximum GST % is 28 (binding).** `MAX_GST_PERCENTAGE` is raised from 5 to 28 so that the other slabs (0, 5, 12, 18, 28) can be used later. The product GST field stays 0 to the maximum, 2 decimals. This resolves the former open item OD-15.7. The database backstop is wider than the application limit (PG-10).

**PG-10 Database invariants (binding).** Added to the hand-written migration, named as given:

| Constraint     | Table               | Rule                                                                                                |
| -------------- | ------------------- | --------------------------------------------------------------------------------------------------- |
| `chk_osi_bill` | `order_sheet_items` | when `final_bill_amount` is not null, `final_bill_amount = final_taxable_amount + final_gst_amount` |
| `chk_pe_gst`   | `purchase_entry`    | `purchase_amount = purchase_taxable_amount + purchase_gst_amount`, and all three are >= 0           |
| `chk_mp_gst`   | `master_product`    | `0 <= gst_percentage <= 100`                                                                        |

The existing `chk_pe_amounts` keeps its meaning (non-negative amounts, `pricing_quantity > 0`). A violation is a 409 (HI-6). See also HI-7e and HI-8.

**PG-11 Effect on purchases: GST is now carried (binding; supersedes PD-31 and PD-32).** `purchase_entry` gets three new required columns, mirroring `order_sheet_items`: `purchase_gst_percentage` (Decimal 5,2), `purchase_taxable_amount` (Decimal 12,2), `purchase_gst_amount` (Decimal 12,2). The existing `purchase_amount` now means TOTAL INCLUDING GST (= taxable + gst). `purchase_rate` stays the frozen basic rate. The purchase screen flags change from `taxExclusive: true`, `gstApplied: false` to `taxExclusive: false`, `gstApplied: true`; the grid cell "Amount" shows the total including GST and "Rate" the basic rate. Details: PD-82 to PD-86.

**PG-12 Effect on reports (binding).** The day report's purchase rows and totals (`purchaseAmount`, `totalPurchaseAmount`) are totals INCLUDING GST. No separate GST column is added (possible follow-up). The client statement is unchanged: it sums `order_sheet_items.final_bill_amount`, the total including GST. Distributor transfers carry quantity only, no money. Details: RP-11, RP-12.

**PG-13 What is deliberately NOT modelled (known limitations).** (a) GST is not effective-dated: one % per product, changing it does not restate frozen lines. (b) HSN is stored on the product only (`master_product.hsn_code`, optional, 4/6/8 digits, not unique). It is not frozen on order or purchase lines and no invoice reads it yet. See PG-15. (c) No cess. (d) No wholesale/retail tier tables: the two rate columns on `distributor_product_rate` are the tiers. (e) MRP is not stored and never billed. Any of these needs a new decision.

**PG-14 No backfill (binding, informational).** The database was wiped before this change and all earlier data was dummy. No migration or backfill of old orders or purchases is documented or needed. Purchase totals are not comparable with data from before this change because there is none.

**PG-15 HSN code is descriptive on the product (binding, new, 2026-12-12).** `master_product.hsn_code` is optional, digits only, 4, 6 or 8 long, and NOT unique: one HSN is a tax class shared by many products (for example several 500 ml milk pouches). `master_product.code` stays the unique internal handle (`PRD000123`), so the day report's `productCode` keeps its meaning. HSN is not frozen on existing order or purchase lines. If invoices are built later, every billed line must copy the HSN of that moment, like `product_label` and the GST %. See PG-13(b).

---

## 4. Worked examples

Basic rates from the dairy price list WEF 04/11/2026 (wholesale tier). GST 5% unless stated. `pricing_quantity` is kg or litres per box. All figures follow PG-1.

| Product              | Basic rate | Pricing qty | GST % | Boxes | Taxable  | GST                              | Total    |
| -------------------- | ---------- | ----------- | ----- | ----- | -------- | -------------------------------- | -------- |
| Buffalo Ghee 1L PP   | 658.58     | 10          | 5     | 1     | 6585.80  | 329.29                           | 6915.09  |
| Buffalo Ghee 1L PP   | 658.58     | 10          | 5     | 10    | 65858.00 | 3292.90                          | 69150.90 |
| Buffalo Ghee 15L Tin | 670.46     | 15          | 5     | 1     | 10056.90 | 502.85 (502.845 rounded half-up) | 10559.75 |
| Paneer 100g          | 412.70     | 4           | 0     | 1     | 1650.80  | 0.00                             | 1650.80  |
| Tetrapack 1L         | 62.09      | 12          | 0     | 1     | 745.08   | 0.00                             | 745.08   |

**Contrast with the price sheet (PG-8).** Multiplying the sheet's printed per-kg Total by the quantity gives 6915.10 for the first row and 69151.00 for 10 boxes. These differ from the invoice figures (6915.09 and 69150.90) by a few paise, because the sheet rounds the per-kg total before multiplying. The system follows invoice logic (round once per line), so bills match the dairy invoice, not the sheet's Total column.

---

## 5. Where each decision lives

| Subject             | Orders                     | Purchase                    | Reports      | Historical integrity |
| ------------------- | -------------------------- | --------------------------- | ------------ | -------------------- |
| Billing formula     | OD-9.9 (supersedes OD-9.3) | PD-82                       | RP-11        | none                 |
| No inclusive switch | OD-9.10                    | PD-82                       | none         | none                 |
| GST % freezing      | OD-9.6, OD-9.7, OD-9.10    | PD-83 (amends PD-20, PD-23) | none         | HI-8                 |
| Rate sources        | OD-9.1, OD-9.11            | PD-26, PD-67, PD-82         | none         | none                 |
| Screen / API flags  | none                       | PD-84                       | none         | none                 |
| Maximum GST %       | OD-9.12 (resolves OD-15.7) | none                        | none         | none                 |
| Database invariants | OD-9.13                    | PD-86                       | none         | HI-7e, HI-8          |
| Report effect       | none                       | PD-85                       | RP-11, RP-12 | none                 |
| Superseded          | OD-9.3                     | PD-31, PD-32                | none         | none                 |

---

## 6. Rules unchanged by this decision

Sparse entry and quantity precision (OD-5), the rate-history guards (OD-10.8) and rate audit (OD-10.16), overlapping rate rows (OD-9.8), zero rates (OD-15.8 stays open), the 2-decimal quantity rule for purchases (PD-27), gatepass date policy (PD-67), tray calculations (they use quantities, not money), and the client statement logic (RP-3).

## 7. Operating note

Master data (rates, GST %) should not change while a paper is being worked on (OD-8.9). A wrong rate on a completed paper is corrected through reopen, rate edit and reprice (OD-17) and, for purchase, recalculation (PD-23).

## 8. Limitations (known)

See PG-13 and PG-15: GST not effective-dated; HSN stored on the product but not frozen on lines and not used by an invoice; no cess; no wholesale/retail tier tables; MRP not stored. Also: a GST slab change takes effect only for lines that have not yet frozen their GST % (an order line before its first morning save and any night bill; a purchase entry before its first save).

## 9. Open verification items

| ID      | Item                                                                                                                                                                                                                                                                  | Current behavior                                                         |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| V-1     | ASSUMPTION: per-line rounding (PG-1) is believed to match the dairy invoice, but has NOT been checked against a real dairy invoice. If the dairy rounds GST per invoice instead of per line, a one-time adjustment is needed. The owner will supply a sample invoice. | Per-line rounding is implemented. Open until a real invoice is compared. |
| OD-15.8 | A rate of 0 is accepted and produces a 0 bill without warning.                                                                                                                                                                                                        | Still open (see `ORDERS_BUSINESS_DECISION.md`).                          |

## Decision Register amendments (2026-12-15)

- **D2:** product GST percentage and order unit changes are audited in `change_audit_log`.
- **B8:** in Purchase, clearing a cell on an already-saved entry saves 0; clearing a never-saved cell leaves it out of the payload.
- **F-11 inactive configurations:** inactive product links, rates, tray rules, procurement rules and priorities stay visible in product configuration reads and UI. Re-adding the same inactive configuration reactivates the existing row instead of creating a duplicate. Tray rules warn on wildcard scope and cannot be deleted once they match order lines.
- **F-12 rate dates:** `effective_from` and `effective_to` date-only inputs normalize to UTC midnight consistently on create and update, preserving rate ordering. A same-date update keeps an existing timestamp so a time of day is not truncated.
