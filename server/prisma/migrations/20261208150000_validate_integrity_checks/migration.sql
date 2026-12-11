-- HI-7b: validate the integrity CHECK constraints that 20261206143446_integrity_hardening_raw
-- created as NOT VALID. A NOT VALID constraint is enforced for every new INSERT / UPDATE but
-- PostgreSQL never checks the rows that already exist, so a restored or clean database could keep
-- unverified history while every tool reports "schema up to date".
--
-- Idempotent: VALIDATE CONSTRAINT on an already-validated constraint is a no-op, so replaying this
-- migration (or deploying to a database where an operator already ran the manual step) is harmless.
--
-- Safe with data: the validation scan takes SHARE UPDATE EXCLUSIVE, which does not block reads or
-- writes, and Prisma runs the migration in one transaction. If any legacy row violates a
-- constraint the whole migration rolls back and no constraint is left half-validated. Recovery:
-- run prisma/verify-db-integrity.sql to locate the offending rows, fix them, mark this migration
-- rolled back with `prisma migrate resolve --rolled-back 20261208150000_validate_integrity_checks`,
-- then deploy again.

ALTER TABLE client_tray_transaction      VALIDATE CONSTRAINT chk_ctt_closing;
ALTER TABLE client_tray_transaction      VALIDATE CONSTRAINT chk_ctt_nonneg;
ALTER TABLE dairy_tray_transaction       VALIDATE CONSTRAINT chk_dtt_closing;
ALTER TABLE dairy_tray_transaction       VALIDATE CONSTRAINT chk_dtt_nonneg;
ALTER TABLE order_sheet_items            VALIDATE CONSTRAINT chk_osi_qty;
ALTER TABLE order_sheet_items            VALIDATE CONSTRAINT chk_osi_pricing;
ALTER TABLE purchase_entry               VALIDATE CONSTRAINT chk_pe_amounts;
ALTER TABLE vehicle_allocation           VALIDATE CONSTRAINT chk_va_qty;
ALTER TABLE distributor_product_rate     VALIDATE CONSTRAINT chk_dpr_range;
ALTER TABLE master_client_rate_product   VALIDATE CONSTRAINT chk_mcrp_range;
ALTER TABLE client_collection            VALIDATE CONSTRAINT chk_cc_nonneg;
ALTER TABLE order_paper                  VALIDATE CONSTRAINT chk_op_dates;