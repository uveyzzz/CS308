package com.cs308.store.order;

import java.math.BigDecimal;
import java.time.Instant;

/** One row of the sales manager's list of returns (SCRUM-66): who returns what, and for how much. */
public record ReturnRow(Long returnId, Long orderId, String customerName, String customerEmail, String productName,
        String variantLabel, int quantity, BigDecimal refundAmount, String reason, ReturnStatus status,
        Instant orderedAt, Instant requestedAt, Instant refundedAt) {
}
