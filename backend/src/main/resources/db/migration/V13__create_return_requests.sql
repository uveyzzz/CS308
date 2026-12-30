-- SCRUM-66: a customer returns some of the items of one order line (requirements 14 and 16).
-- The refund amount is copied here when the return is requested, from the price paid on the order
-- line, so a later price change or the end of a discount never changes it.
-- The revenue report (SCRUM-67) subtracts refund_amount on the day of refunded_at.
CREATE TABLE return_requests (
    id            BIGSERIAL     PRIMARY KEY,
    order_item_id BIGINT        NOT NULL REFERENCES order_items(id),
    quantity      INT           NOT NULL CHECK (quantity > 0),
    reason        VARCHAR(500),
    status        VARCHAR(20)   NOT NULL DEFAULT 'REQUESTED'
                  CHECK (status IN ('REQUESTED', 'APPROVED', 'REJECTED', 'REFUNDED')),
    refund_amount NUMERIC(12,2) NOT NULL CHECK (refund_amount >= 0),
    refund_ref    VARCHAR(64),                              -- the mock bank's refund id
    requested_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
    decided_at    TIMESTAMPTZ,                              -- approved or rejected
    refunded_at   TIMESTAMPTZ,
    -- Money is given back only together with its date and the bank's id.
    CONSTRAINT return_requests_refund_check CHECK (
        (status = 'REFUNDED') = (refunded_at IS NOT NULL AND refund_ref IS NOT NULL))
);

CREATE INDEX idx_return_requests_order_item_id ON return_requests(order_item_id);
CREATE INDEX idx_return_requests_refunded_at   ON return_requests(refunded_at);

-- Keep the Supabase Data API out of this table (see V1).
ALTER TABLE return_requests ENABLE ROW LEVEL SECURITY;
