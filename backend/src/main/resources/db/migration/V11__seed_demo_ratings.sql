-- SCRUM-47: demo ratings, so product cards show stars and the "Popular" sort has data.
-- Ratings only, no comments: comments go through the product manager's approval, which the demo
-- shows live. These six accounts exist only to give the ratings. Their password hash is not a
-- valid BCrypt hash, so nobody can log in with them.
-- Demo data shortcut: these raters have no delivered orders. Real customers still can rate a
-- product only after it was delivered to them (requirement 5, enforced in ReviewService).

INSERT INTO users (full_name, email, password_hash, role)
SELECT 'Demo Rater ' || n, 'demo.rater' || n || '@store.test', '!no-login', 'CUSTOMER'
FROM generate_series(1, 6) AS n;

INSERT INTO reviews (product_id, user_id, rating)
SELECT p.id, u.id, v.rating
FROM (VALUES
    ('basic-tee-black', 1, 5),
    ('basic-tee-black', 2, 5),
    ('basic-tee-black', 3, 4),
    ('basic-tee-black', 4, 5),
    ('basic-tee-black', 5, 4),
    ('basic-tee-black', 6, 5),
    ('classic-white-sneakers', 1, 5),
    ('classic-white-sneakers', 2, 4),
    ('classic-white-sneakers', 3, 5),
    ('classic-white-sneakers', 4, 5),
    ('classic-white-sneakers', 5, 4),
    ('classic-white-sneakers', 6, 5),
    ('straight-leg-jeans', 1, 4),
    ('straight-leg-jeans', 2, 5),
    ('straight-leg-jeans', 3, 4),
    ('straight-leg-jeans', 4, 4),
    ('straight-leg-jeans', 5, 5),
    ('ribbed-knit-top', 1, 4),
    ('ribbed-knit-top', 2, 4),
    ('ribbed-knit-top', 3, 5),
    ('ribbed-knit-top', 4, 3),
    ('ribbed-knit-top', 5, 4),
    ('canvas-tote-bag', 1, 4),
    ('canvas-tote-bag', 2, 5),
    ('canvas-tote-bag', 3, 4),
    ('canvas-tote-bag', 4, 4),
    ('oxford-button-down-shirt', 1, 5),
    ('oxford-button-down-shirt', 2, 4),
    ('oxford-button-down-shirt', 3, 4),
    ('oxford-button-down-shirt', 4, 5),
    ('slim-fit-chinos', 1, 4),
    ('slim-fit-chinos', 2, 3),
    ('slim-fit-chinos', 3, 4),
    ('slim-fit-chinos', 4, 4),
    ('silk-blend-blouse', 1, 5),
    ('silk-blend-blouse', 2, 5),
    ('silk-blend-blouse', 3, 4),
    ('stylish-denim-jacket', 1, 4),
    ('stylish-denim-jacket', 2, 5),
    ('stylish-denim-jacket', 3, 3),
    ('stylish-denim-jacket', 4, 4),
    ('leather-belt', 1, 5),
    ('leather-belt', 2, 4),
    ('leather-belt', 3, 5),
    ('linen-summer-dress', 1, 4),
    ('linen-summer-dress', 2, 4),
    ('linen-summer-dress', 3, 5),
    ('relaxed-cargo-pants', 1, 3),
    ('relaxed-cargo-pants', 2, 4),
    ('relaxed-cargo-pants', 3, 3),
    ('quilted-puffer-jacket', 1, 5),
    ('quilted-puffer-jacket', 2, 4),
    ('quilted-puffer-jacket', 3, 4),
    ('merino-crew-sweater', 1, 5),
    ('merino-crew-sweater', 2, 5),
    ('merino-crew-sweater', 3, 4),
    ('leather-crossbody-bag', 1, 4),
    ('leather-crossbody-bag', 2, 5),
    ('leather-crossbody-bag', 3, 4),
    ('wrap-midi-dress', 1, 4),
    ('wrap-midi-dress', 2, 3),
    ('wrap-midi-dress', 3, 4),
    ('wool-overcoat', 1, 5),
    ('wool-overcoat', 2, 5),
    ('waxed-field-jacket', 1, 4),
    ('waxed-field-jacket', 2, 3)
) AS v(slug, rater, rating)
JOIN products p ON p.slug = v.slug
JOIN users u ON u.email = 'demo.rater' || v.rater || '@store.test';

-- Same calculation as ReviewRepository.refreshProductRating.
UPDATE products p
SET rating_count = r.cnt,
    avg_rating   = r.avg
FROM (SELECT product_id, COUNT(*) AS cnt, ROUND(AVG(rating), 2) AS avg FROM reviews GROUP BY product_id) r
WHERE p.id = r.product_id;
