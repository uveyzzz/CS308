package com.cs308.store.order;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * GET /api/orders/{id}/invoice. The amounts come from order_items, which keep the prices paid at
 * purchase time, never from today's product prices. The PDF shows the same data.
 * A return invoice (SCRUM-76) has the same shape, with only the returned product and quantity as its line.
 * customerTaxId is the copy kept on the invoice (V10), not the current profile value; null if none.
 */
public record InvoiceResponse(Long invoiceId, String invoiceNumber, Instant issuedAt, Long orderId,
        String customerName, String customerEmail, String customerTaxId, String billingAddress,
        String shippingAddress, String cardLast4, List<Line> lines, BigDecimal totalAmount,
        InvoiceType type) {

    public record Line(String productName, String variantLabel, int quantity, BigDecimal unitPrice,
            BigDecimal lineTotal) {

        static Line from(OrderItem item) {
            return new Line(item.getProductName(), item.getVariantLabel(), item.getQuantity(), item.getUnitPrice(),
                    item.lineTotal());
        }

        /** Only the returned items, at the price the customer paid. */
        static Line from(OrderItem item, ReturnRequest request) {
            return new Line(item.getProductName(), item.getVariantLabel(), request.getQuantity(), item.getUnitPrice(),
                    request.getRefundAmount());
        }
    }
}
