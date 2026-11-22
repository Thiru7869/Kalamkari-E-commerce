-- A piece comes back once.
--
-- `ReturnRequest_one_open_per_order` already allows one *open* request per
-- order, but a request that is received and then closed stops counting as open,
-- so a customer could ask again and an admin could receive the same piece a
-- second time, putting it back on sale twice. At most one request per order may
-- ever have been received. A request that was rejected, or closed without the
-- piece arriving, has no `receivedAt`, so the customer can still ask again
-- after either.
--
-- This is additive. It would fail, loudly and without changing anything, only
-- on a database that already holds two received requests for one order, which
-- the application has never been able to produce since the first was released.
CREATE UNIQUE INDEX "ReturnRequest_one_received_per_order"
  ON "ReturnRequest" ("orderId")
  WHERE "receivedAt" IS NOT NULL;

-- Stock can only be returned by a request that was actually received.
ALTER TABLE "ReturnRequest" ADD CONSTRAINT "ReturnRequest_stock_needs_receipt"
  CHECK (NOT "returnToStock" OR "receivedAt" IS NOT NULL);
