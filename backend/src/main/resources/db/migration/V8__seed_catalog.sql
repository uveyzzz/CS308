-- Demo catalog: categories, products, details, costs and variants, so a fresh database (local or
-- Supabase) shows a store without manual steps. It includes the cases the demo needs:
--   discounted products ........ stylish-denim-jacket (30%), linen-summer-dress (20%), classic-white-sneakers (15%), canvas-tote-bag (10%)
--   out of stock ............... canvas-tote-bag (every variant 0)
--   low stock (5 or fewer) ..... leather-belt (2 + 2)

-- 12 categories: 4 top-level (Shoes is a leaf) and 8 children.
INSERT INTO categories (name, description, slug, parent_id) VALUES
    ('Women',       'Women''s clothing',     'women',       NULL),
    ('Men',         'Men''s clothing',       'men',         NULL),
    ('Accessories', 'Bags and belts',        'accessories', NULL),
    ('Shoes',       'Sneakers and boots',    'shoes',       NULL);

INSERT INTO categories (name, description, slug, parent_id)
SELECT v.name, v.description, v.slug, p.id
FROM (VALUES
    ('Tops',      'Women''s tops and shirts', 'women-tops',      'women'),
    ('Dresses',   'Dresses for every day',    'women-dresses',   'women'),
    ('Outerwear', 'Women''s jackets, coats',  'women-outerwear', 'women'),
    ('Tops',      'Men''s tees and shirts',   'men-tops',        'men'),
    ('Trousers',  'Jeans and chinos',         'men-trousers',    'men'),
    ('Outerwear', 'Men''s jackets, coats',    'men-outerwear',   'men'),
    ('Bags',      'Tote and shoulder bags',   'bags',            'accessories'),
    ('Belts',     'Leather and canvas belts', 'belts',           'accessories')
) AS v(name, description, slug, parent_slug)
JOIN categories p ON p.slug = v.parent_slug;

-- 18 products. final_price is generated from price and discount_rate.
INSERT INTO products (category_id, name, slug, price, discount_rate, sales_count)
SELECT c.id, v.name, v.slug, v.price, v.discount_rate, v.sales_count
FROM (VALUES
    ('women-tops',      'Silk Blend Blouse',        'silk-blend-blouse',        89.90,  0, 42),
    ('women-tops',      'Ribbed Knit Top',          'ribbed-knit-top',          39.90,  0, 65),
    ('women-dresses',   'Linen Summer Dress',       'linen-summer-dress',      129.90, 20, 31),
    ('women-dresses',   'Wrap Midi Dress',          'wrap-midi-dress',         149.90,  0, 18),
    ('women-outerwear', 'Wool Overcoat',            'wool-overcoat',           299.90,  0, 12),
    ('women-outerwear', 'Quilted Puffer Jacket',    'quilted-puffer-jacket',   189.90,  0, 27),
    ('men-tops',        'Basic Tee Black',          'basic-tee-black',          24.90,  0, 120),
    ('men-tops',        'Oxford Button-Down Shirt', 'oxford-button-down-shirt', 59.90,  0, 54),
    ('men-tops',        'Merino Crew Sweater',      'merino-crew-sweater',      99.90,  0, 23),
    ('men-trousers',    'Slim Fit Chinos',          'slim-fit-chinos',          69.90,  0, 48),
    ('men-trousers',    'Straight Leg Jeans',       'straight-leg-jeans',       79.90,  0, 77),
    ('men-trousers',    'Relaxed Cargo Pants',      'relaxed-cargo-pants',      74.90,  0, 29),
    ('men-outerwear',   'Stylish Denim Jacket',     'stylish-denim-jacket',    119.90, 30, 36),
    ('men-outerwear',   'Waxed Field Jacket',       'waxed-field-jacket',      219.90,  0,  9),
    ('bags',            'Canvas Tote Bag',          'canvas-tote-bag',          34.90, 10, 58),
    ('bags',            'Leather Crossbody Bag',    'leather-crossbody-bag',   139.90,  0, 21),
    ('belts',           'Leather Belt',             'leather-belt',             44.90,  0, 33),
    ('shoes',           'Classic White Sneakers',   'classic-white-sneakers',   94.90, 15, 91)
) AS v(category_slug, name, slug, price, discount_rate, sales_count)
JOIN categories c ON c.slug = v.category_slug;

-- Detail page data (requirement 9). Model and serial number come from the product id.
INSERT INTO product_details (product_id, description, model, serial_number, material, care_instructions, fit,
                             warranty_status, distributor_name, distributor_contact)
SELECT p.id, v.description, 'M-' || lpad(p.id::text, 4, '0'), 'SN-2026-' || lpad(p.id::text, 5, '0'),
       v.material, v.care, v.fit, '2 years', 'Aegean Textiles Ltd.', 'orders@aegean-textiles.test'
FROM (VALUES
    ('silk-blend-blouse',        'A soft, flowing blouse for the office and evenings out.',   '70% silk, 30% cotton', 'Dry clean only',             'regular'),
    ('ribbed-knit-top',          'A stretchy ribbed top that goes with everything.',          '95% cotton, 5% elastane', 'Machine wash 30°C',       'slim'),
    ('linen-summer-dress',       'A light linen dress that stays cool on hot days.',          '100% linen',           'Machine wash 30°C, line dry', 'regular'),
    ('wrap-midi-dress',          'A wrap dress with an adjustable waist and midi length.',    '100% viscose',         'Hand wash cold',             'regular'),
    ('wool-overcoat',            'A warm, tailored overcoat in heavy wool.',                  '80% wool, 20% polyamide', 'Dry clean only',          'regular'),
    ('quilted-puffer-jacket',    'A light puffer jacket with a water-repellent shell.',       'Recycled polyester',   'Machine wash 30°C',          'regular'),
    ('basic-tee-black',          'A heavy cotton tee, the one you reach for every day.',      '100% cotton',          'Machine wash 40°C',          'regular'),
    ('oxford-button-down-shirt', 'A classic oxford shirt with a button-down collar.',         '100% cotton',          'Machine wash 40°C, iron',    'regular'),
    ('merino-crew-sweater',      'A fine merino sweater that does not itch.',                 '100% merino wool',     'Hand wash cold',             'regular'),
    ('slim-fit-chinos',          'Slim chinos with a little stretch for comfort.',            '98% cotton, 2% elastane', 'Machine wash 30°C',       'slim'),
    ('straight-leg-jeans',       'Straight leg jeans in a mid-weight denim.',                 '100% cotton denim',    'Machine wash 30°C inside out', 'regular'),
    ('relaxed-cargo-pants',      'Relaxed cargo pants with six pockets.',                     '100% cotton twill',    'Machine wash 40°C',          'relaxed'),
    ('stylish-denim-jacket',     'A classic denim jacket that gets better with wear.',        '100% cotton denim',    'Machine wash 30°C',          'regular'),
    ('waxed-field-jacket',       'A waxed cotton jacket for wet weather.',                    'Waxed cotton',         'Wipe clean, re-wax yearly',  'regular'),
    ('canvas-tote-bag',          'A roomy tote for the market, the beach or the laptop.',     'Heavy cotton canvas',  'Spot clean',                 NULL),
    ('leather-crossbody-bag',    'A small crossbody bag in full-grain leather.',              'Full-grain leather',   'Wipe with a damp cloth',     NULL),
    ('leather-belt',             'A plain leather belt with a brushed steel buckle.',         'Full-grain leather',   'Wipe with a damp cloth',     NULL),
    ('classic-white-sneakers',   'Clean white leather sneakers with a cushioned sole.',       'Leather upper, rubber sole', 'Wipe clean',           NULL)
) AS v(slug, description, material, care, fit)
JOIN products p ON p.slug = v.slug;

-- Cost is NULL (= 50% of the price, requirement 11) except where the product manager knows it.
INSERT INTO product_costs (product_id, cost)
SELECT p.id, v.cost
FROM (VALUES
    ('basic-tee-black', 9.50),
    ('stylish-denim-jacket', 48.00),
    ('wool-overcoat', 140.00)
) AS v(slug, cost)
JOIN products p ON p.slug = v.slug;

INSERT INTO product_costs (product_id, cost)
SELECT id, NULL FROM products WHERE id NOT IN (SELECT product_id FROM product_costs);

-- Variants: sizes by category, two colours each, 25 in stock. Stock codes look like P0007-M-BLK.
INSERT INTO product_variants (product_id, size, color, stock_quantity, sku)
SELECT p.id, s.size, c.color, 25,
       'P' || lpad(p.id::text, 4, '0') || '-' || s.size || '-' || upper(left(c.color, 3))
FROM products p
JOIN categories cat ON cat.id = p.category_id
CROSS JOIN LATERAL unnest(
    CASE WHEN cat.slug IN ('bags', 'belts') THEN ARRAY['ONE']
         WHEN cat.slug = 'shoes'            THEN ARRAY['40', '41', '42']
         ELSE ARRAY['S', 'M', 'L'] END) AS s(size)
CROSS JOIN (VALUES ('Black'), ('Navy')) AS c(color);

-- The demo cases: one product sold out, one nearly sold out.
UPDATE product_variants SET stock_quantity = 0
WHERE product_id = (SELECT id FROM products WHERE slug = 'canvas-tote-bag');

UPDATE product_variants SET stock_quantity = 2
WHERE product_id = (SELECT id FROM products WHERE slug = 'leather-belt');
