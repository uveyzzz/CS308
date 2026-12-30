package com.cs308.store.order;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * A return as the customer sees it in the order history (SCRUM-66).
 *
 * @param refundedAt null until the money is returned
 */
public record ReturnSummary(Long id, Long orderItemId, int quantity, ReturnStatus status, BigDecimal refundAmount,
        Instant requestedAt, Instant refundedAt) {

    public static ReturnSummary from(ReturnRequest request) {
        return new ReturnSummary(request.getId(), request.getOrderItemId(), request.getQuantity(),
                request.getStatus(), request.getRefundAmount(), request.getRequestedAt(), request.getRefundedAt());
    }
}
