-- Tax ID on the invoice (requirement 14). The invoice keeps the customer's tax ID as it was when
-- the invoice was issued, so a later profile change does not rewrite an old invoice.
-- Encrypted by the backend (TaxIdConverter), like users.tax_id. Empty when the customer has none.
ALTER TABLE invoices ADD COLUMN customer_tax_id VARCHAR(255);
