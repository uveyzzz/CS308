package com.cs308.store.order;

import java.time.Instant;

/** What a status change or a cancellation returns: the order's new status, and when it was delivered (null until then). */
public record OrderStatusResponse(Long id, OrderStatus status, Instant deliveredAt) {

    public static OrderStatusResponse from(Order order) {
        return new OrderStatusResponse(order.getId(), order.getStatus(), order.getDeliveredAt());
    }
}
