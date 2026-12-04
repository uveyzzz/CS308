package com.cs308.store.payment;

/**
 * The bank refused the payment (requirement 4). It becomes a 402 Payment Required with the bank's
 * reason. Thrown inside OrderService.place, it rolls the whole order back: no order, no stock change.
 * The message never contains the card number (requirement 17).
 */
public class PaymentDeclinedException extends RuntimeException {

    public PaymentDeclinedException(String reason) {
        super(reason);
    }
}
