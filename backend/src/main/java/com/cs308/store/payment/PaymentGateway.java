package com.cs308.store.payment;

import java.math.BigDecimal;

/**
 * The bank that takes the customer's money (requirements 4, 15). An interface, so the order code
 * does not depend on which bank is behind it and tests can replace it with a mock.
 */
public interface PaymentGateway {

    /**
     * Charges the card.
     *
     * @return the bank's transaction id, stored as orders.payment_ref
     * @throws PaymentDeclinedException if the bank refuses the payment
     */
    String charge(BigDecimal amount, String cardNumber);

    /**
     * Gives back all or part of an earlier payment to the same card (requirement 16, SCRUM-66).
     * The bank finds the card by its own payment id, because the store never keeps card numbers.
     *
     * @param paymentRef the id charge() returned for the order
     * @return the bank's id of the refund, stored as return_requests.refund_ref
     */
    String refund(String paymentRef, BigDecimal amount);
}
