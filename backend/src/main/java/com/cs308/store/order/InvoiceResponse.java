package com.cs308.store.order;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * GET /api/orders/{id}/invoice. The amounts come from order_items, which keep the prices paid at
 * purchase time, never from today's product prices. The PDF shows the same data.
 * customerTaxId is the copy kept on the invoice (V10), not the current profile value; null if none.
 */
public record InvoiceResponse(Long invoiceId, String invoiceNumber, Instant issuedAt, Long orderId,
        String customerName, String customerEmail, String customerTaxId, String billingAddress,
        String shippingAddress, String cardLast4, List<Line> lines, BigDecimal totalAmount) {

    public record Line(String productName, String variantLabel, int quantity, BigDecimal unitPrice,
            BigDecimal lineTotal) {

        static Line from(OrderItem item) {
            return new Line(item.getProductName(), item.getVariantLabel(), item.getQuantity(), item.getUnitPrice(),
                    item.lineTotal());
        }
    }
}
