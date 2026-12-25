package com.cs308.store.catalog;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

/** A new price for one product (SCRUM-62). The discount stays as it is. */
public record PriceChangeRequest(
        @NotNull(message = "Enter a price")
        @DecimalMin(value = "0.01", message = "Price must be more than 0")
        @Digits(integer = 10, fraction = 2, message = "Price can have at most 2 decimals") BigDecimal price) {
}
