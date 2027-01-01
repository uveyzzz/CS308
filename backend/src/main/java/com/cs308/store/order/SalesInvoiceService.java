package com.cs308.store.order;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.common.FieldValidationException;
import com.cs308.store.common.PageResponse;

/** The sales manager's view of invoices (requirement 11, SCRUM-63). */
@Service
public class SalesInvoiceService {

    static final int MAX_PAGE_SIZE = 50;

    private final InvoiceRepository invoices;

    public SalesInvoiceService(InvoiceRepository invoices) {
        this.invoices = invoices;
    }

    /**
     * Invoices issued between two dates, both days included, newest first.
     * The dates are days in the store's time zone (the same one the invoice numbers use), so an
     * invoice issued at 01:00 in Istanbul on 1 December is in December, not in November.
     *
     * @param from first day, as YYYY-MM-DD
     * @param to   last day, as YYYY-MM-DD; not before from
     * @param type SALE or RETURN for one kind of invoice (SCRUM-76); null or blank for both
     */
    @Transactional(readOnly = true)
    public PageResponse<SalesInvoiceRow> invoices(String from, String to, String type, int page, int size) {
        LocalDate firstDay = parseDay("from", from);
        LocalDate lastDay = parseDay("to", to);
        if (lastDay.isBefore(firstDay)) {
            throw new FieldValidationException("to", "The end date cannot be before the start date");
        }
        InvoiceType only = parseType(type);
        Instant start = firstDay.atStartOfDay(InvoiceNumbers.STORE_ZONE).toInstant();
        // The day after the last one, so every invoice of the last day is in the range.
        Instant end = lastDay.plusDays(1).atStartOfDay(InvoiceNumbers.STORE_ZONE).toInstant();
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
        return PageResponse.from(invoices.findIssuedBetween(start, end, only != InvoiceType.RETURN,
                only != InvoiceType.SALE, pageable), row -> row);
    }

    private static InvoiceType parseType(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return InvoiceType.valueOf(value.trim());
        } catch (IllegalArgumentException e) {
            throw new FieldValidationException("type", "Use SALE or RETURN");
        }
    }

    private static LocalDate parseDay(String field, String value) {
        if (value == null || value.isBlank()) {
            throw new FieldValidationException(field, "Choose a date");
        }
        try {
            return LocalDate.parse(value.trim());
        } catch (DateTimeParseException e) {
            throw new FieldValidationException(field, "Use a date like 2026-12-01");
        }
    }
}
