package com.cs308.store.catalog;

import java.math.BigDecimal;

/**
 * One line of the product manager's product list (SCRUM-65). Unlike ProductSummary it also shows
 * removed products, so active tells them apart.
 */
public record AdminProductRow(Long id, String name, String slug, Long categoryId, String categoryName,
        BigDecimal price, BigDecimal finalPrice, boolean active, int totalStock) {

    /** The category must already be loaded (ProductAdminRepository fetches it with the product). */
    static AdminProductRow from(Product p) {
        return new AdminProductRow(p.getId(), p.getName(), p.getSlug(), p.getCategory().getId(),
                p.getCategory().getName(), p.getPrice(), p.getFinalPrice(), p.isActive(), p.getTotalStock());
    }
}
