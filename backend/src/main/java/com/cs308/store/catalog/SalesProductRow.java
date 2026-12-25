package com.cs308.store.catalog;

import java.math.BigDecimal;

/**
 * One line of the sales manager's price list (SCRUM-62): the price, the discount rate in % and
 * the price customers pay after the discount.
 */
public record SalesProductRow(Long id, String name, String slug, String categoryName, BigDecimal price,
        BigDecimal discountRate, BigDecimal finalPrice, int totalStock, String imageUrl) {

    /** The category must already be loaded (ProductPricingRepository fetches it with the product). */
    static SalesProductRow from(Product p) {
        return new SalesProductRow(p.getId(), p.getName(), p.getSlug(), p.getCategory().getName(), p.getPrice(),
                p.getDiscountRate(), p.getFinalPrice(), p.getTotalStock(), p.getMainImageUrl());
    }
}
