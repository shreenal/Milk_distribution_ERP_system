-- CreateTable
CREATE TABLE "paper_void_log" (
    "id" SERIAL NOT NULL,
    "paper_id" INTEGER NOT NULL,
    "order_date" DATE NOT NULL,
    "sale_date" DATE NOT NULL,
    "status" "OrderPaperStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "user_id" INTEGER,
    "details" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "paper_void_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "paper_void_log_sale_date_idx" ON "paper_void_log"("sale_date");
