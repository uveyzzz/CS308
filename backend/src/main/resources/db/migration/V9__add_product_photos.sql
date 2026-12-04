-- Product photos for the V8 demo catalog, and colour names that match what each photo shows.
-- Photos are hotlinked from Unsplash (free to use under the Unsplash License,
-- https://unsplash.com/license), so the browser needs internet access to show them.

UPDATE products p
SET main_image_url = 'https://images.unsplash.com/photo-' || v.photo || '?auto=format&fit=crop&w=900&h=1100&q=80'
FROM (VALUES
    ('silk-blend-blouse',        '1571222786315-b5edfd76d4e5'),
    ('ribbed-knit-top',          '1785273751508-ec5ab6b61270'),
    ('linen-summer-dress',       '1532675432006-329c6fed7045'),
    ('wrap-midi-dress',          '1678801868819-4e17d4ea7cde'),
    ('wool-overcoat',            '1539533018447-63fcce2678e3'),
    ('quilted-puffer-jacket',    '1548950939-629ecb4d7101'),
    ('basic-tee-black',          '1583743814966-8936f5b7be1a'),
    ('oxford-button-down-shirt', '1602810316693-3667c854239a'),
    ('merino-crew-sweater',      '1614975059251-992f11792b9f'),
    ('slim-fit-chinos',          '1473966968600-fa801b869a1a'),
    ('straight-leg-jeans',       '1542272604-787c3835535d'),
    ('relaxed-cargo-pants',      '1584865288642-42078afe6942'),
    ('stylish-denim-jacket',     '1611312449408-fcece27cdbb7'),
    ('waxed-field-jacket',       '1776843370483-4f793bc14739'),
    ('canvas-tote-bag',          '1574365569389-a10d488ca3fb'),
    ('leather-crossbody-bag',    '1600857062241-98e5dba7f214'),
    ('leather-belt',             '1664286074176-5206ee5dc878'),
    ('classic-white-sneakers',   '1634671494478-18ae96453241')
) AS v(slug, photo)
WHERE p.slug = v.slug;

-- V8 gave every product the colours Black and Navy. Rename them to the colours in the photos.
-- A colour keeps its name where it already fits; a new name never reuses "Black" or "Navy" of
-- another row, so the (product, size, colour) unique key is not hit while rows are renamed.
-- Stock code suffixes follow the new names (P0007-M-BLA -> P0007-M-WHI).
UPDATE product_variants pv
SET color = CASE pv.color WHEN 'Black' THEN v.for_black ELSE v.for_navy END,
    sku   = left(pv.sku, length(pv.sku) - 3)
            || upper(left(CASE pv.color WHEN 'Black' THEN v.for_black ELSE v.for_navy END, 3))
FROM products p
JOIN (VALUES
    ('silk-blend-blouse',        'Burgundy',   'Ivory'),
    ('ribbed-knit-top',          'White',      'Beige'),
    ('linen-summer-dress',       'Cream',      'Sand'),
    ('wrap-midi-dress',          'Black',      'Rust'),
    ('wool-overcoat',            'Black',      'Camel'),
    ('quilted-puffer-jacket',    'Black',      'Red'),
    ('oxford-button-down-shirt', 'White',      'Light Blue'),
    ('slim-fit-chinos',          'Khaki',      'Navy'),
    ('straight-leg-jeans',       'Light Blue', 'Dark Blue'),
    ('relaxed-cargo-pants',      'Black',      'Khaki'),
    ('stylish-denim-jacket',     'Mid Blue',   'Dark Blue'),
    ('waxed-field-jacket',       'Olive',      'Brown'),
    ('canvas-tote-bag',          'Black',      'Natural'),
    ('leather-crossbody-bag',    'Black',      'Tan'),
    ('leather-belt',             'Black',      'Brown'),
    ('classic-white-sneakers',   'White',      'Off-White')
) AS v(slug, for_black, for_navy) ON v.slug = p.slug
WHERE pv.product_id = p.id
  AND pv.color IN ('Black', 'Navy');
