-- SCRUM-76: a refund has its own invoice, in the same table as the sales invoices, so both are listed,
-- printed and emailed the same way (requirements 11 and 16).
-- return_request_id is empty on a sales invoice. total_amount is positive on both kinds, so a report
-- has to subtract the return invoices.
ALTER TABLE invoices ADD COLUMN return_request_id BIGINT UNIQUE REFERENCES return_requests(id);

-- An order still has at most one sales invoice, but it can now also have return invoices.
ALTER TABLE invoices DROP CONSTRAINT invoices_order_id_key;
CREATE UNIQUE INDEX invoices_one_sale_per_order ON invoices(order_id) WHERE return_request_id IS NULL;
