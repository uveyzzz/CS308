package com.cs308.store.order;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * A return as the customer sees it in the order history (SCRUM-66).
 *
 * @param refundedAt    null until the money is returned
 * @param invoiceNumber the return invoice (SCRUM-76), whose PDF is at
 *                      GET /api/orders/{id}/returns/{returnId}/invoice/pdf; null until the money is returned
 */
public record ReturnSummary(Long id, Long orderItemId, int quantity, ReturnStatus status, BigDecimal refundAmount,
        Instant requestedAt, Instant refundedAt, String invoiceNumber) {

    public static ReturnSummary from(ReturnRequest request, String invoiceNumber) {
        return new ReturnSummary(request.getId(), request.getOrderItemId(), request.getQuantity(),
                request.getStatus(), request.getRefundAmount(), request.getRequestedAt(), request.getRefundedAt(),
                invoiceNumber);
    }
}
