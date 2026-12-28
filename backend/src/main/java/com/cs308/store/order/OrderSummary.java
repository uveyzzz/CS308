package com.cs308.store.order;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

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

    /**
     * @param returnableQuantity how many items the customer can still return now (SCRUM-66); 0 if the
     *                           order is not delivered or was placed more than 30 days ago
     * @param returns            the returns of this line, oldest first
     */
    public record Line(Long orderItemId, Long variantId, String productName, String variantLabel, int quantity,
            BigDecimal unitPrice, BigDecimal lineTotal, int returnableQuantity, List<ReturnSummary> returns) {
    }

    /**
     * @param invoice       null if the order has no invoice
     * @param returnsByItem the returns of each order line, by order line id
     */
    public static OrderSummary from(Order order, Invoice invoice, List<OrderItem> items,
            Map<Long, List<ReturnRequest>> returnsByItem) {
        boolean returnable = order.isReturnable(Instant.now());
        List<Line> lines = items.stream()
                .map(item -> line(item, returnable, returnsByItem.getOrDefault(item.getId(), List.of())))
                .toList();
        return new OrderSummary(order.getId(), order.getStatus(), order.getTotalAmount(), order.getCreatedAt(),
                order.getDeliveredAt(), order.getShippingAddress(),
                invoice == null ? null : invoice.getInvoiceNumber(), lines);
    }

    private static Line line(OrderItem item, boolean returnable, List<ReturnRequest> returns) {
        return new Line(item.getId(), item.getVariantId(), item.getProductName(), item.getVariantLabel(),
                item.getQuantity(), item.getUnitPrice(), item.lineTotal(),
                returnable ? ReturnService.quantityLeft(item, returns) : 0,
                returns.stream().map(ReturnSummary::from).toList());
    }
}
