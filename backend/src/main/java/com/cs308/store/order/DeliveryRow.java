package com.cs308.store.order;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * One line of the product manager's delivery list (requirement 12): delivery id, customer id,
 * product id, quantity, total price, delivery address and whether it is completed, like the
 * delivery_list view in V6. The status and the order date are added so the page can show the
 * next step. One row per order line, so an order with two products has two rows.
 */
public record DeliveryRow(Long deliveryId, Long orderId, Long customerId, Long productId, String productName,
        String variantLabel, int quantity, BigDecimal totalPrice, String deliveryAddress, OrderStatus status,
        boolean completed, Instant orderedAt) {

    /** Used by the query in OrderItemRepository: completed is worked out from the status. */
    public DeliveryRow(Long deliveryId, Long orderId, Long customerId, Long productId, String productName,
            String variantLabel, int quantity, BigDecimal totalPrice, String deliveryAddress, OrderStatus status,
            Instant orderedAt) {
        this(deliveryId, orderId, customerId, productId, productName, variantLabel, quantity, totalPrice,
                deliveryAddress, status, status == OrderStatus.DELIVERED, orderedAt);
    }
}
