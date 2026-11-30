-- The database refuses values the application could never have written.
--
-- Order.status is free text (the schema avoids native enums on purpose; see
-- CLAUDE.md), so a typo in a hand-run UPDATE or a future code path that skips
-- `transitionOrder` could store a status no screen knows how to show. The list
-- below is ORDER_STATUSES in src/lib/orders.ts; change both together.
--
-- Stock, prices and order totals are integer paise or counts and are never
-- negative: stock is decremented by a conditional updateMany that cannot go
-- below zero, and a negative total is a bug, not an order.
--
-- NOT VALID: the constraints apply to every new or updated row at once, but
-- existing rows are not scanned, so this migration takes no long lock and cannot
-- fail on an old row. After checking production data, the store can run
--   ALTER TABLE "Order" VALIDATE CONSTRAINT "Order_status_check";
-- (and likewise for the others) to have existing rows checked too.
-- Payment status and method are deliberately left unconstrained: their full
-- vocabulary is spread across the payment and refund services.
ALTER TABLE "Order" ADD CONSTRAINT "Order_status_check"
  CHECK ("status" IN ('PENDING', 'CONFIRMED', 'IN_PRODUCTION', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED')) NOT VALID;

ALTER TABLE "Order" ADD CONSTRAINT "Order_total_nonnegative_check"
  CHECK ("total" >= 0 AND "subtotal" >= 0 AND "shipping" >= 0) NOT VALID;

ALTER TABLE "Product" ADD CONSTRAINT "Product_stock_nonnegative_check"
  CHECK ("stock" >= 0) NOT VALID;

ALTER TABLE "Product" ADD CONSTRAINT "Product_price_nonnegative_check"
  CHECK ("price" >= 0) NOT VALID;
