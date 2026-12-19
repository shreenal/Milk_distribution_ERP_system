# Historical Integrity: Business Decisions (Source of Truth)

**Scope:** every module. **Purpose:** a completed transaction must keep its original business meaning
when master data changes later. If code and this file disagree, this file wins. Decision IDs `HI-n`.
Rule for changes: a new or amended HI id, approved by the business owner, before code changes.

## HI-1 Names printed on historical reports

| Master                                         | Printed on                                              | Policy                                                                                                                                                                              | Mechanism                             |
| ---------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Product label, order unit                      | statements, day report, purchase messages               | Snapshot                                                                                                                                                                            | OD-10.4, PD-81 (unchanged)            |
| Tray type brand and colour                     | tray ledgers                                            | Locked once used                                                                                                                                                                    | OD-10.15 (unchanged)                  |
| Expense type name                              | day report, cash settlement                             | Locked once used (409)                                                                                                                                                              | `ExpenseTypesService.update`          |
| Bank name                                      | day report, cash settlement                             | Locked once used (409)                                                                                                                                                              | `BanksService.update`                 |
| Employee name                                  | day report, cash settlement                             | Locked once used (409)                                                                                                                                                              | `EmployeesService.update`             |
| Vehicle name and number                        | day report (purchase, dairy trays), allocation messages | Locked once used (409)                                                                                                                                                              | `VehiclesService.update`              |
| Group (route) name                             | day report, cash settlement                             | Snapshot `order_sheet.group_name`, written at sheet generation, never updated                                                                                                       | `PaperRepository.generateOrderSheets` |
| Client name, code, shop name; distributor name | statements, day report                                  | Live (accepted, OD-10.4). A party identity does not change what was bought. Documents that must show party names as issued (invoices) snapshot them on the document itself (INV-5). | none                                  |
| Notes:                                         |

- Replacement procedure for a locked master: create a new record, deactivate the old one.
- `order_sheet.group_name` of sheets generated before this version was backfilled from the group's name at migration time.

## HI-2 Foreign keys of historical data are RESTRICT

`order_sheet_items.tray_type_id`, `purchase_entry.tray_type_id`, `master_product.product_type_id`,
`master_product.packaging_type_id` and the four optional columns of `product_tray_rule` are
`ON DELETE RESTRICT`. They defaulted to SET NULL, which would have rewritten history (for tray types null means
"no rule matched then", OD-10.5; for a tray rule null means "any"). This corrects OD-10.12, which wrongly said
every involved foreign key was Restrict. Explicit SET NULL stays only where it is intended:
`purchase_entry.source_allocation_id` (PD-37) and the vehicle assignments of drivers and groups (the vehicle service refuses a delete while assigned).

## HI-3 Guard reads use the guard's transaction

Every read that a master-data guard depends on runs through the same serializable transaction as the write:
procurement-rule, tray-rule and transfer-rule reference checks, brand checks of product-type / tray-type,
and the dairy check of a brand. Tray-rule create validates inside its transaction.
Not yet in the transaction (accepted, existence checks only): the pre-transaction lookups in `ProductsService.update`,
`ClientsService.update` and the `create` methods.

## HI-4 Reports read one snapshot

The day report and the client statement run all their queries in one repeatable-read transaction
(`runReadSnapshot`, 30 s limit). The day report's FINALIZED check is part of that snapshot.

## HI-5 Users with history are never deleted

Delete is refused (409) once the user appears in `paper_audit_log`, `purchase_paper.signed_off_by` or `paper_void_log`.
Deactivate instead (sessions are revoked). The two foreign keys are RESTRICT.

## HI-6 Database errors map to HTTP by SQLSTATE

Unique (23505), foreign key (23503), check (23514) and serialization (40001) failures are mapped to 409 whatever
shape the driver adapter surfaces (including raw SQL). The serialization 409 keeps `Retry-After` (PA-11.9).

## HI-7 Database-level backstops

a. Unique index `master_product_identity_nulls_equal_key` (NULL type / packaging compare equal), part of the migration.
b. CHECK constraints (created NOT VALID by their migration, then validated by 20261208_validate_integrity_checks, so a clean or restored database finishes with all 12 validated and no manual step is required): non-negative quantities and amounts, positive conversion factors, effective_to >= effective_from, and closing = opening + taken - returned on both tray ledgers.
c. Triggers reject updates of the frozen columns of `order_sheet_items` (OD-10.1) and `purchase_entry` (PD-20, PD-21, PD-81).
`tray_type_id`, rate, gatepass date and the three amounts (taxable, GST, total) of a purchase entry stay editable (PD-34, PD-23). `purchase_gst_percentage` is frozen with the rate's other frozen siblings (PD-83); admin rate recalculation never changes it.
Deliberate maintenance: `SET LOCAL app.allow_frozen_update = 'on'` inside the transaction.
d. Deliberately no exclusion constraint on overlapping rates: OD-9.1 allows overlaps (latest effective-from wins).
e. Money invariants (2026-12-10), in addition to the constraints of item b and added to the hand-written migration: `chk_osi_bill` (`order_sheet_items`: when `final_bill_amount` is not null it equals `final_taxable_amount + final_gst_amount`), `chk_pe_gst` (`purchase_entry`: `purchase_amount = purchase_taxable_amount + purchase_gst_amount`, all three >= 0) and `chk_mp_gst` (`master_product`: `0 <= gst_percentage <= 100`). The existing `chk_pe_amounts` keeps its meaning (non-negative, `pricing_quantity > 0`). See `PRICING_AND_GST_BUSINESS_DECISION.md` (PG-10).

## HI-8 GST percentage is frozen on the line (2026-12-10)

A line keeps the GST % it was billed with, so a later change of `master_product.gst_percentage` never restates a finished transaction. Orders: `final_gst_percentage` is kept after the first morning save and on reopen, and is never re-read at reprice; the night bill uses the product's current GST % (OD-9.6, OD-9.7, OD-9.10). Purchases: `purchase_gst_percentage` is frozen at the first save of the entry together with the rate, pricing quantity and label, and the admin rate recalculation keeps it (PD-83). The inclusive/exclusive flag no longer exists (`master_product.is_gst_inclusive` and `order_sheet_items.final_gst_inclusive` were removed, PG-4), so there is nothing else to freeze. GST is not effective-dated (PG-13): the freeze is the only protection. Money stored on a line is internally consistent by constraint: total = taxable + GST (HI-7e).

## Deployment

1. Take a backup.
2. Run prisma migrate deploy (applies 20261205_historical_integrity, 20261206143446_integrity_hardening_raw and 20261208_validate_integrity_checks, which validates all 12 CHECK constraints).
3. `prisma generate`.
4. If the validation migration fails, a legacy row violates a constraint and nothing is left half-validated (the migration is one transaction). Run prisma/verify-db-integrity.sql to locate those rows, fix them, then prisma migrate resolve --rolled-back 20261208150000_validate_integrity_checks and deploy again.
5. Seeds and tests that insert `order_sheet` rows must set `group_name`.
6. (2026-12-10) Seeds and tests that insert `purchase_entry` rows must set `purchase_gst_percentage`, `purchase_taxable_amount` and `purchase_gst_amount`, with `purchase_amount` equal to their sum (`chk_pe_gst`). The database was wiped before the pricing change and all earlier data was dummy, so no backfill of old rows is documented or needed (PG-14).

## Verification (one test each)

- Rename a used expense type, bank, employee and vehicle: 409. Rename an unused one: succeeds.
- Rename a group after a sheet exists: the cash-settlement screen and the day report keep the old route name.
- Delete a used tray type, packaging type, product type, or a brand with tray rules, directly in SQL: rejected.
- Update a frozen column of an order line or purchase entry in SQL: rejected (SQLSTATE 23514, HTTP 409 via the API).
- A concurrent group-category change and a procurement-rule update: one fails with a retryable 409.
- Reopen a paper while a day report is running: the report is internally consistent.
- Delete a user who finalized a paper: 409.
- A raw-SQL write that violates a foreign key (for example a collection save for a missing client) answers 409, not 500.
- (2026-12-10) Change a product's GST % after a purchase entry or a finished order line exists: the line keeps its GST % and amounts; only new lines use the new %.
- (2026-12-10) Insert, in SQL, a purchase entry whose `purchase_amount` is not taxable + GST, or an order line whose `final_bill_amount` is not taxable + GST: rejected (`chk_pe_gst`, `chk_osi_bill`; HTTP 409 via the API).

## Residual risks

Client and distributor names are live (HI-1). Product-related lookups in `ProductsService.update` run before its transaction (HI-3). GST is not effective-dated (PG-13): a GST % changed between the order and the first morning save, or before a purchase entry's first save, applies to that line.

## Decision Register amendments (2026-12-15)

- **D3:** `change_audit_log.user_id` has a foreign key to `users(id)` with Restrict; the migration first sets orphan values to NULL.
- **F3:** finished DONE outbox rows older than 90 days and expired/revoked refresh tokens older than 30 days are purged daily. FAILED and DISMISSED outbox rows and all audit logs are never purged.
- **B10:** a no-operation sheet rejects Orders, Collections, Client Trays and Cash Settlement writes; marking is refused while non-zero data exists. No data is auto-deleted. Client tray propagation skips no-operation sheets, and the day report excludes their sales, collections, client trays and cash settlement (F-02/F-03/F-04).
- **F-13 (2026-12-16):** legacy no-operation sheets with stored data stay read-only and excluded. Morning validation skips them, reprice excludes their delivered lines, and stale vehicle allocations from their demand are ignored at night submit so they do not block submission. Their stored rows are preserved.
- **Q3 (2026-12-16):** when a cascade changes a FINALIZED paper's client-tray ledger, the same transaction writes a `change_audit_log` row with the trigger paper id and the before and after ledger rows (`CLIENT_TRAYS_FINALIZED_LEDGER_CHANGED`). Dairy trays (as implemented, for now): the dairy cascade writes no such row and the outbox row is the only record (DT-11.5); `DAIRY_TRAYS_FINALIZED_LEDGER_CHANGED` is not implemented. The client-tray part is not verified against code here. Audit rows are never purged, so this record outlives the 90-day purge of DONE outbox rows (F3, B12).
- **Q4 (2026-12-16):** legacy no-operation sheets that still hold data are not deleted or changed. They stay excluded and read-only for saves. The admin reviews them with `server/scripts/no-operation-impact.sql`, then unmarks a sheet, clears or corrects the data through the normal save screens, and marks it no-operation again if needed.
