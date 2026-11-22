-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "idempotencyKey" TEXT;

-- CreateTable
CREATE TABLE "Refund" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "razorpayRefundId" TEXT,
    "reason" TEXT NOT NULL,
    "note" TEXT,
    "reference" TEXT,
    "failureReason" TEXT,
    "initiatedBy" TEXT,
    "returnRequestId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "Refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReturnRequest" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "adminNote" TEXT,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3),
    "returnToStock" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ReturnRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Refund_razorpayRefundId_key" ON "Refund"("razorpayRefundId");

-- CreateIndex
CREATE INDEX "Refund_orderId_idx" ON "Refund"("orderId");

-- CreateIndex
CREATE INDEX "Refund_status_idx" ON "Refund"("status");

-- CreateIndex
CREATE INDEX "ReturnRequest_orderId_idx" ON "ReturnRequest"("orderId");

-- CreateIndex
CREATE INDEX "ReturnRequest_status_idx" ON "ReturnRequest"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Order_idempotencyKey_key" ON "Order"("idempotencyKey");

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_returnRequestId_fkey" FOREIGN KEY ("returnRequestId") REFERENCES "ReturnRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReturnRequest" ADD CONSTRAINT "ReturnRequest_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Integrity rules the ORM cannot state.
--
-- A refund is a positive amount in paise with a known status; a manual refund
-- always carries the reference that lets someone find it in a bank statement.
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_status_known"
  CHECK ("status" IN ('PENDING', 'PROCESSED', 'FAILED', 'MANUAL'));
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_manual_has_reference"
  CHECK ("status" <> 'MANUAL' OR ("reference" IS NOT NULL AND length(btrim("reference")) > 0));

ALTER TABLE "ReturnRequest" ADD CONSTRAINT "ReturnRequest_status_known"
  CHECK ("status" IN ('REQUESTED', 'APPROVED', 'REJECTED', 'RECEIVED', 'CLOSED'));

-- At most one open return per order. Rejected and closed requests do not count,
-- so a customer can ask again after a rejection. The database enforces this, so
-- two simultaneous requests cannot both succeed.
CREATE UNIQUE INDEX "ReturnRequest_one_open_per_order"
  ON "ReturnRequest" ("orderId")
  WHERE "status" IN ('REQUESTED', 'APPROVED', 'RECEIVED');
