-- Money records outlive the order's convenience.
--
-- Refunds and returns were created with ON DELETE CASCADE from Order, so
-- deleting an order would have silently deleted the record of every refund paid
-- against it. A refund is a financial record: it is the evidence that money left
-- the store and where it went. RESTRICT makes the delete fail instead, so an
-- order that has refunds or returns cannot be removed until a person has dealt
-- with them on purpose.
--
-- The application archives orders and never deletes them, so nothing it does
-- changes. The development seed, which does delete orders, now clears refunds
-- and returns first. The constraint is replaced rather than the earlier
-- migration edited: that one is already applied to databases.
ALTER TABLE "Refund" DROP CONSTRAINT "Refund_orderId_fkey";
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReturnRequest" DROP CONSTRAINT "ReturnRequest_orderId_fkey";
ALTER TABLE "ReturnRequest" ADD CONSTRAINT "ReturnRequest_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
