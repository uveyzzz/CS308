package com.cs308.store.order;

import jakarta.validation.constraints.NotNull;

/** Body of PATCH /api/admin/sales/returns/{id}: {"status": "APPROVED"}, "REJECTED" or "REFUNDED". */
public record ReturnStatusRequest(@NotNull(message = "Status is required") ReturnStatus status) {
}
