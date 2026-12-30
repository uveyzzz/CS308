package com.cs308.store.catalog;

import java.math.BigDecimal;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * The product manager's "add product" form (SCRUM-65): the product, its details (requirement 9)
 * and at least one variant with its starting stock. The size limits match the table columns, so
 * a value that is too long is a 400 with a message, not a database error.
 */
public record NewProductRequest(
        @NotNull(message = "Category is required") Long categoryId,
        @NotBlank(message = "Name is required") @Size(max = 200) String name,
        @NotNull(message = "Price is required")
        @DecimalMin(value = "0.01", message = "Price must be above 0")
        @Digits(integer = 10, fraction = 2, message = "Price can have at most 2 decimals") BigDecimal price,
        @Size(max = 500) @ImageAddress String mainImageUrl,
        @NotBlank(message = "Description is required") @Size(max = 5000) String description,
        @NotBlank(message = "Model is required") @Size(max = 100) String model,
        @NotBlank(message = "Serial number is required") @Size(max = 100) String serialNumber,
        @Size(max = 200) String material,
        @Size(max = 2000) String careInstructions,
        @Size(max = 50) String fit,
        @NotBlank(message = "Warranty status is required") @Size(max = 100) String warrantyStatus,
        @NotBlank(message = "Distributor is required") @Size(max = 200) String distributorName,
        @Size(max = 200) String distributorContact,
        @NotEmpty(message = "Add at least one variant") @Size(max = 50) List<@Valid NewVariant> variants) {

    /** One size and colour, e.g. M / Black with 20 in stock. */
    public record NewVariant(
            @NotBlank(message = "Size is required") @Size(max = 10) String size,
            @NotBlank(message = "Colour is required") @Size(max = 30) String color,
            @Min(value = 0, message = "Stock cannot be negative") int stock) {
    }
}
