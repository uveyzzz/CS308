package com.cs308.store.order;

import jakarta.validation.constraints.NotNull;

/** Body of PATCH /api/admin/products/orders/{id}/status: {"status": "IN_TRANSIT"} or {"status": "DELIVERED"}. */
public record StatusChangeRequest(@NotNull(message = "Status is required") OrderStatus status) {
}
