package com.cs308.store.payment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

class MockBankPaymentGatewayTest {

    private static final BigDecimal AMOUNT = new BigDecimal("279.80");

    private final MockBankPaymentGateway bank = new MockBankPaymentGateway();

    @ParameterizedTest
    @ValueSource(strings = { "4111111111111111", "4242424242424242", "5555555555554444" })
    void validCardIsApprovedWithATransactionId(String card) {
        assertThat(bank.charge(AMOUNT, card)).startsWith("MOCK-");
    }

    @Test
    void everyPaymentGetsItsOwnTransactionId() {
        assertThat(bank.charge(AMOUNT, "4111111111111111")).isNotEqualTo(bank.charge(AMOUNT, "4111111111111111"));
    }

    @Test
    void insufficientFundsTestCardIsDeclined() {
        assertThatThrownBy(() -> bank.charge(AMOUNT, "4000000000009995"))
                .isInstanceOf(PaymentDeclinedException.class)
                .hasMessage("Insufficient funds");
    }

    @Test
    void declinedTestCardIsDeclined() {
        assertThatThrownBy(() -> bank.charge(AMOUNT, "4000000000000002"))
                .isInstanceOf(PaymentDeclinedException.class)
                .hasMessage("Payment declined by the bank");
    }

    @Test
    void numberThatFailsLuhnIsDeclinedAsInvalid() {
        // 4111 1111 1111 1111 with the last digit mistyped.
        assertThatThrownBy(() -> bank.charge(AMOUNT, "4111111111111112"))
                .isInstanceOf(PaymentDeclinedException.class)
                .hasMessage("Invalid card number");
    }

    @Test
    void declineMessageNeverContainsTheCardNumber() {
        assertThatThrownBy(() -> bank.charge(AMOUNT, "4111111111111112"))
                .message().doesNotContain("4111111111111112").doesNotContain("1112");
    }

    @ParameterizedTest
    @ValueSource(strings = { "4111111111111111", "4000000000009995", "4000000000000002", "4012888888881881" })
    void luhnAcceptsValidNumbers(String card) {
        assertThat(MockBankPaymentGateway.passesLuhn(card)).isTrue();
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = { "4111111111111112", "1234567812345678", "4111-1111-1111-1111", "411111111111", "41111111111111111111" })
    void luhnRejectsInvalidNumbers(String card) {
        assertThat(MockBankPaymentGateway.passesLuhn(card)).isFalse();
    }

    /** SCRUM-66. */
    @Test
    void refundsAKnownPayment() {
        assertThat(bank.refund("MOCK-1", new BigDecimal("80.00"))).startsWith("MOCK-REFUND-").hasSizeLessThanOrEqualTo(64);
    }

    @Test
    void refundWithoutAPaymentIsRefused() {
        assertThatThrownBy(() -> bank.refund(" ", new BigDecimal("80.00"))).isInstanceOf(IllegalArgumentException.class);
    }
}
