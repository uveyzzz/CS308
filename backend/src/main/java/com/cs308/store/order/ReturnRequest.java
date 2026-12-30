package com.cs308.store.order;

import java.math.BigDecimal;
import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** A row of return_requests (V13): a customer gives back some items of one order line (SCRUM-66). */
@Entity
@Table(name = "return_requests")
public class ReturnRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, updatable = false)
    private Long orderItemId;

    @Column(nullable = false, updatable = false)
    private int quantity;

    @Column(length = 500, updatable = false)
    private String reason;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ReturnStatus status;

    /** What the customer gets back: the price paid for one item times the quantity. */
    @Column(nullable = false, updatable = false, precision = 12, scale = 2)
    private BigDecimal refundAmount;

    /** The mock bank's id of the refund, null until the money is returned. */
    @Column(length = 64)
    private String refundRef;

    @Column(nullable = false, updatable = false)
    private Instant requestedAt;

    @Column
    private Instant decidedAt;

    @Column
    private Instant refundedAt;

    /** JPA needs an empty constructor; application code uses the one below. */
    protected ReturnRequest() {
    }

    /**
     * The refund is worked out from the order line, not from the product. The line keeps the price
     * paid with the discount of that day, so the amount is right even if the discount is over
     * (requirement 16).
     */
    public ReturnRequest(OrderItem item, int quantity, String reason) {
        if (quantity <= 0 || quantity > item.getQuantity()) {
            throw new IllegalArgumentException("quantity must be between 1 and " + item.getQuantity());
        }
        this.orderItemId = item.getId();
        this.quantity = quantity;
        this.reason = reason;
        this.refundAmount = item.getUnitPrice().multiply(BigDecimal.valueOf(quantity));
        this.status = ReturnStatus.REQUESTED;
        this.requestedAt = Instant.now();
    }

    /** The sales manager's answer: APPROVED or REJECTED. */
    public void decide(ReturnStatus decision) {
        if (decision == ReturnStatus.REFUNDED) {
            throw new IllegalArgumentException("Use refund() for the last step");
        }
        moveTo(decision);
        this.decidedAt = Instant.now();
    }

    /** The last step: the product is back and the bank returned the money. */
    public void refund(String refundRef) {
        moveTo(ReturnStatus.REFUNDED);
        this.refundRef = refundRef;
        this.refundedAt = Instant.now();
    }

    /** ReturnService checks the step first and answers 409, so the exception is only a safety net. */
    private void moveTo(ReturnStatus target) {
        if (!status.canBecome(target)) {
            throw new IllegalStateException("A return in " + status + " cannot move to " + target);
        }
        this.status = target;
    }

    public Long getId() {
        return id;
    }

    public Long getOrderItemId() {
        return orderItemId;
    }

    public int getQuantity() {
        return quantity;
    }

    public String getReason() {
        return reason;
    }

    public ReturnStatus getStatus() {
        return status;
    }

    public BigDecimal getRefundAmount() {
        return refundAmount;
    }

    public String getRefundRef() {
        return refundRef;
    }

    public Instant getRequestedAt() {
        return requestedAt;
    }

    public Instant getDecidedAt() {
        return decidedAt;
    }

    public Instant getRefundedAt() {
        return refundedAt;
    }
}
