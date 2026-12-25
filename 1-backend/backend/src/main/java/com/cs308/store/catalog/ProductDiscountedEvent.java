package com.cs308.store.catalog;

import java.math.BigDecimal;

/**
 * Published after the sales manager gives a product a new or bigger discount (SCRUM-62). The
 * wishlist (SCRUM-64) listens for it to email the customers who saved the product (requirement 11),
 * so the pricing code does not need to know about wishlists. Use @TransactionalEventListener to
 * react only once the new price is saved.
 */
public record ProductDiscountedEvent(Long productId, String productName, String slug, BigDecimal oldDiscountRate,
        BigDecimal newDiscountRate, BigDecimal price, BigDecimal finalPrice) {
}
