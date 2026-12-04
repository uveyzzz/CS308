package com.cs308.store.order;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * One order in the customer's order history (requirement 3, SCRUM-39). The lines show the names
 * and prices copied at purchase time. Never the card number, the cost or the payment reference.
 *
 * @param deliveredAt   null until the order is delivered
 * @param invoiceNumber the order's invoice (SCRUM-36), whose PDF is at GET /api/orders/{id}/invoice/pdf;
 *                      null only for orders placed before invoices existed
 */
public record OrderSummary(Long id, OrderStatus status, BigDecimal totalAmount, Instant createdAt,
        Instant deliveredAt, String shippingAddress, String invoiceNumber, List<Line> items) {

    public record Line(Long variantId, String productName, String variantLabel, int quantity,
            BigDecimal unitPrice, BigDecimal lineTotal) {
    }

    /** @param invoice null if the order has no invoice */
    public static OrderSummary from(Order order, Invoice invoice, List<OrderItem> items) {
        List<Line> lines = items.stream()
                .map(item -> new Line(item.getVariantId(), item.getProductName(), item.getVariantLabel(),
                        item.getQuantity(), item.getUnitPrice(), item.lineTotal()))
                .toList();
        return new OrderSummary(order.getId(), order.getStatus(), order.getTotalAmount(), order.getCreatedAt(),
                order.getDeliveredAt(), order.getShippingAddress(),
                invoice == null ? null : invoice.getInvoiceNumber(), lines);
    }
}
