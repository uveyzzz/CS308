-- SCRUM-64: the products a customer saved to the wishlist. It holds products, not variants:
-- the size and colour are chosen when the product is added to the cart.
CREATE TABLE wishlist_items (
    user_id    BIGINT      NOT NULL REFERENCES users(id),
    product_id BIGINT      NOT NULL REFERENCES products(id),
    added_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, product_id)   -- a product is saved once
);

-- Keep the Supabase Data API out of this table (see V1).
ALTER TABLE wishlist_items ENABLE ROW LEVEL SECURITY;
