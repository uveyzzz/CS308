package com.cs308.store.catalog;

/**
 * One size and colour in the product manager's stock list (SCRUM-70). Removed products are listed
 * too (productActive false), after the active ones, so their stock can still be corrected.
 */
public record StockRow(Long productId, String productName, boolean productActive, Long variantId,
        String size, String color, String sku, int stock) {
}
