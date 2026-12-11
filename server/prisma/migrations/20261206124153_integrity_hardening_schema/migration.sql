-- CreateTable
CREATE TABLE "change_audit_log" (
    "id" SERIAL NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" INTEGER,
    "order_paper_id" INTEGER,
    "action" TEXT NOT NULL,
    "user_id" INTEGER,
    "details" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "change_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "change_audit_log_entity_entity_id_idx" ON "change_audit_log"("entity", "entity_id");

-- CreateIndex
CREATE INDEX "change_audit_log_order_paper_id_created_at_idx" ON "change_audit_log"("order_paper_id", "created_at");

-- CreateIndex
CREATE INDEX "change_audit_log_created_at_idx" ON "change_audit_log"("created_at");

-- CreateIndex
CREATE INDEX "client_tray_transaction_tray_type_id_idx" ON "client_tray_transaction"("tray_type_id");

-- CreateIndex
CREATE INDEX "client_tray_transaction_client_id_tray_type_id_category_idx" ON "client_tray_transaction"("client_id", "tray_type_id", "category");

-- CreateIndex
CREATE INDEX "dairy_tray_transaction_vehicle_id_delivery_session_tray_typ_idx" ON "dairy_tray_transaction"("vehicle_id", "delivery_session", "tray_type_id");

-- CreateIndex
CREATE INDEX "master_client_delivery_group_id_idx" ON "master_client"("delivery_group_id");

-- CreateIndex
CREATE INDEX "master_client_owner_distributor_id_idx" ON "master_client"("owner_distributor_id");

-- CreateIndex
CREATE INDEX "master_product_product_group_id_idx" ON "master_product"("product_group_id");

-- CreateIndex
CREATE INDEX "master_product_product_type_id_idx" ON "master_product"("product_type_id");

-- CreateIndex
CREATE INDEX "master_product_packaging_type_id_idx" ON "master_product"("packaging_type_id");

-- CreateIndex
CREATE INDEX "master_product_product_order_unit_id_idx" ON "master_product"("product_order_unit_id");

-- CreateIndex
CREATE INDEX "order_paper_status_idx" ON "order_paper"("status");

-- CreateIndex
CREATE INDEX "order_sheet_items_tray_type_id_idx" ON "order_sheet_items"("tray_type_id");

-- CreateIndex
CREATE INDEX "order_sheet_product_product_id_idx" ON "order_sheet_product"("product_id");

-- CreateIndex
CREATE INDEX "product_tray_rule_tray_type_id_idx" ON "product_tray_rule"("tray_type_id");

-- CreateIndex
CREATE INDEX "purchase_entry_product_id_idx" ON "purchase_entry"("product_id");

-- CreateIndex
CREATE INDEX "purchase_entry_product_link_id_idx" ON "purchase_entry"("product_link_id");

-- CreateIndex
CREATE INDEX "purchase_entry_vehicle_id_idx" ON "purchase_entry"("vehicle_id");

-- CreateIndex
CREATE INDEX "purchase_entry_tray_type_id_idx" ON "purchase_entry"("tray_type_id");

-- CreateIndex
CREATE INDEX "vehicle_allocation_product_id_idx" ON "vehicle_allocation"("product_id");

-- CreateIndex
CREATE INDEX "vehicle_allocation_vehicle_id_idx" ON "vehicle_allocation"("vehicle_id");

-- CreateIndex
CREATE INDEX "vehicle_allocation_distributor_id_idx" ON "vehicle_allocation"("distributor_id");
