package com.cs308.store.order;

import java.time.ZoneId;

/**
 * Readable invoice numbers such as INV-2026-000123 (SCRUM-36). The number is built from the order id,
 * which the database makes unique, so two invoices can never get the same number and no counter
 * table is needed. The year is the order's year in Turkey.
 */
public final class InvoiceNumbers {

    static final ZoneId STORE_ZONE = ZoneId.of("Europe/Istanbul");

    private InvoiceNumbers() {
    }

    public static String of(Order order) {
        int year = order.getCreatedAt().atZone(STORE_ZONE).getYear();
        return String.format("INV-%d-%06d", year, order.getId());
    }
}
