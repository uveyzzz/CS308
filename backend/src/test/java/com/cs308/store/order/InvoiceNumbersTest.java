package com.cs308.store.order;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class InvoiceNumbersTest {

    private static Order order(long id, String createdAt) {
        Order order = new Order(7L, new BigDecimal("100.00"), "Tuzla", "Tuzla", "1111", "MOCK-1");
        ReflectionTestUtils.setField(order, "id", id);
        ReflectionTestUtils.setField(order, "createdAt", Instant.parse(createdAt));
        return order;
    }

    @Test
    void numberHasTheYearAndTheOrderIdWithSixDigits() {
        assertThat(InvoiceNumbers.of(order(123, "2026-12-04T10:00:00Z"))).isEqualTo("INV-2026-000123");
    }

    @Test
    void differentOrdersGetDifferentNumbers() {
        assertThat(InvoiceNumbers.of(order(1, "2026-12-04T10:00:00Z")))
                .isNotEqualTo(InvoiceNumbers.of(order(2, "2026-12-04T10:00:00Z")));
    }

    @Test
    void yearIsTheYearInTurkey() {
        // 22:30 UTC on 31 December is already 1 January in Istanbul (UTC+3).
        assertThat(InvoiceNumbers.of(order(5, "2026-12-31T22:30:00Z"))).isEqualTo("INV-2027-000005");
    }
}
