package com.cs308.store.order;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Body of POST /api/orders/{id}/returns: {"orderItemId": 9, "quantity": 1, "reason": "Too small"}. */
public record NewReturnRequest(
        @NotNull(message = "Choose a product") Long orderItemId,
        @NotNull(message = "Quantity is required") @Min(value = 1, message = "Return at least 1 item") Integer quantity,
        @Size(max = 500, message = "The reason can be at most 500 characters") String reason) {
}
