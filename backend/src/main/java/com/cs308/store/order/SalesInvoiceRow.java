package com.cs308.store.order;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * One row of the sales manager's invoice list (SCRUM-63, requirement 11): the invoice, who it was
 * issued to, its total and where the order is now. The total is the one on the invoice, so a later
 * price change never changes it.
 */
public record SalesInvoiceRow(Long invoiceId, String invoiceNumber, Instant issuedAt, Long orderId,
        String customerName, String customerEmail, BigDecimal totalAmount, OrderStatus orderStatus,
        InvoiceType type) {

    /** Used by the query in InvoiceRepository: the type follows from the return the invoice belongs to. */
    public SalesInvoiceRow(Long invoiceId, String invoiceNumber, Instant issuedAt, Long orderId, String customerName,
            String customerEmail, BigDecimal totalAmount, OrderStatus orderStatus, Long returnRequestId) {
        this(invoiceId, invoiceNumber, issuedAt, orderId, customerName, customerEmail, totalAmount, orderStatus,
                InvoiceType.of(returnRequestId));
    }
}
