package com.cs308.store.order;

import java.math.BigDecimal;
import java.time.Instant;

import com.cs308.store.common.TaxIdConverter;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * A row of the invoices table (V6). An order has one sales invoice (requirement 4) and one return
 * invoice for each refund (V16, SCRUM-76).
 */
@Entity
@Table(name = "invoices")
public class Invoice {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long orderId;

    /** The refund this invoice is for (SCRUM-76), null on a sales invoice. */
    @Column(unique = true, updatable = false)
    private Long returnRequestId;

    @Column(nullable = false, unique = true, length = 30)
    private String invoiceNumber;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal totalAmount;

    @Column(nullable = false, updatable = false)
    private Instant issuedAt;

    /** Null until the PDF has been emailed to the customer. */
    @Column
    private Instant emailedAt;

    /**
     * The customer's tax ID when the invoice was issued (V10), stored encrypted. It is copied, not
     * read from the profile, so changing the profile later does not change an issued invoice.
     */
    @Convert(converter = TaxIdConverter.class)
    @Column(name = "customer_tax_id", updatable = false)
    private String customerTaxId;

    /** JPA needs an empty constructor; application code uses the ones below. */
    protected Invoice() {
    }

    /** An invoice for a customer without a tax ID. */
    public Invoice(Long orderId, String invoiceNumber, BigDecimal totalAmount) {
        this(orderId, invoiceNumber, totalAmount, null);
    }

    public Invoice(Long orderId, String invoiceNumber, BigDecimal totalAmount, String customerTaxId) {
        this.orderId = orderId;
        this.invoiceNumber = invoiceNumber;
        this.totalAmount = totalAmount;
        this.customerTaxId = customerTaxId;
        this.issuedAt = Instant.now();
    }

    /**
     * The invoice of a refund: the refunded amount, with the tax ID of the original sales invoice.
     *
     * @param customerTaxId null if the sales invoice had none
     */
    public static Invoice forReturn(Long orderId, ReturnRequest request, String customerTaxId) {
        Invoice invoice = new Invoice(orderId, null, request.getRefundAmount(), customerTaxId);
        invoice.returnRequestId = request.getId();
        invoice.invoiceNumber = InvoiceNumbers.ofReturn(request.getId(), invoice.issuedAt);
        return invoice;
    }

    public void markEmailed() {
        this.emailedAt = Instant.now();
    }

    public boolean isEmailed() {
        return emailedAt != null;
    }

    public Long getId() {
        return id;
    }

    public Long getOrderId() {
        return orderId;
    }

    public Long getReturnRequestId() {
        return returnRequestId;
    }

    public InvoiceType getType() {
        return InvoiceType.of(returnRequestId);
    }

    public String getInvoiceNumber() {
        return invoiceNumber;
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public Instant getIssuedAt() {
        return issuedAt;
    }

    public Instant getEmailedAt() {
        return emailedAt;
    }

    public String getCustomerTaxId() {
        return customerTaxId;
    }
}
