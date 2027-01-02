package com.cs308.store.catalog;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * The product manager's new stock for one variant (SCRUM-70).
 *
 * @param stock         the new value: 0 or more
 * @param expectedStock the value the manager saw when the page loaded. The change is saved only if
 *                      the stock is still this value, so an order placed in the meantime is never
 *                      overwritten (see ProductVariantRepository#setStockIfUnchanged).
 */
public record StockChangeRequest(
        @NotNull(message = "Stock is required")
        @Min(value = 0, message = "Stock cannot be negative")
        @Max(value = 100000, message = "Stock can be at most 100000") Integer stock,
        @NotNull(message = "The stock you saw is required")
        @Min(value = 0, message = "Stock cannot be negative") Integer expectedStock) {
}
