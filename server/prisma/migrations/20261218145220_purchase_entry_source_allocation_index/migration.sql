-- VA-5.14: Purchase keeps source_allocation_id (FK onDelete: SetNull). Without an
-- index, every vehicle_allocation delete (every Vehicle Allocation save) scans
-- purchase_entry.
CREATE INDEX "purchase_entry_source_allocation_id_idx" ON "purchase_entry"("source_allocation_id");
