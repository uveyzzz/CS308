package com.cs308.store.catalog;

import java.math.BigDecimal;
import java.util.List;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

/**
 * A discount for the selected products (SCRUM-62, requirement 11): the rate in %, between 0 and
 * 99.99. 0 removes the discount. Every product gets the same rate.
 */
public record DiscountRequest(
        @NotEmpty(message = "Select at least one product") List<@NotNull Long> productIds,
        @NotNull(message = "Enter a discount rate")
        @DecimalMin(value = "0", message = "Discount cannot be negative")
        @DecimalMax(value = "100", inclusive = false, message = "Discount must be less than 100%")
        @Digits(integer = 3, fraction = 2, message = "Discount can have at most 2 decimals") BigDecimal discountRate) {
}
