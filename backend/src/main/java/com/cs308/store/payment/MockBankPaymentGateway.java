package com.cs308.store.payment;

import java.math.BigDecimal;
import java.util.UUID;

import org.springframework.stereotype.Component;

/**
 * A pretend bank for the demo (requirements 4, 15). Its rules, also listed in the README:
 *
 * 1. A card number that fails the Luhn check is declined as invalid.
 * 2. Two fixed test cards are always declined:
 *    4000 0000 0000 9995 (insufficient funds) and 4000 0000 0000 0002 (declined by the bank).
 * 3. Every other valid number, for example 4111 1111 1111 1111, is approved.
 *
 * Card limits and real card verification are out of scope (requirement 15).
 * It never stores or logs the card number, and no message it creates contains it (requirement 17).
 */
@Component
public class MockBankPaymentGateway implements PaymentGateway {

    static final String INSUFFICIENT_FUNDS_CARD = "4000000000009995";
    static final String DECLINED_CARD = "4000000000000002";

    @Override
    public String charge(BigDecimal amount, String cardNumber) {
        if (!passesLuhn(cardNumber)) {
            throw new PaymentDeclinedException("Invalid card number");
        }
        if (INSUFFICIENT_FUNDS_CARD.equals(cardNumber)) {
            throw new PaymentDeclinedException("Insufficient funds");
        }
        if (DECLINED_CARD.equals(cardNumber)) {
            throw new PaymentDeclinedException("Payment declined by the bank");
        }
        return "MOCK-" + UUID.randomUUID();
    }

    /** Every refund of a known payment is accepted. */
    @Override
    public String refund(String paymentRef, BigDecimal amount) {
        if (paymentRef == null || paymentRef.isBlank() || amount.signum() < 0) {
            throw new IllegalArgumentException("A refund needs a payment and an amount");
        }
        return "MOCK-REFUND-" + UUID.randomUUID();
    }

    /**
     * The Luhn check that real card numbers pass. From the rightmost digit, double every second
     * digit (subtract 9 if that gives more than 9) and add up all digits. A valid number gives a
     * sum that ends in 0. It catches a single mistyped digit and most swapped neighbours.
     */
    static boolean passesLuhn(String cardNumber) {
        if (cardNumber == null || !cardNumber.matches("[0-9]{13,19}")) {
            return false;
        }
        int sum = 0;
        boolean doubleIt = false;
        for (int i = cardNumber.length() - 1; i >= 0; i--) {
            int digit = cardNumber.charAt(i) - '0';
            if (doubleIt) {
                digit *= 2;
                if (digit > 9) {
                    digit -= 9;
                }
            }
            sum += digit;
            doubleIt = !doubleIt;
        }
        return sum % 10 == 0;
    }
}
