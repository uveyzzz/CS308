package com.cs308.store.order;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.common.FieldValidationException;

/**
 * Revenue and profit/loss for the sales manager (SCRUM-67, requirement 11). Days are days in the
 * store's time zone, like the invoice list, so an order placed at 01:00 in Istanbul on 1 December
 * counts for 1 December.
 */
@Service
public class SalesReportService {

    /** A year at most, so the chart stays readable and the query small. */
    static final int MAX_DAYS = 366;

    private final SalesReportRepository report;

    public SalesReportService(SalesReportRepository report) {
        this.report = report;
    }

    /**
     * @param from first day, as YYYY-MM-DD
     * @param to   last day, as YYYY-MM-DD; not before from, and at most a year after it
     */
    @Transactional(readOnly = true)
    public SalesReport report(String from, String to) {
        LocalDate firstDay = parseDay("from", from);
        LocalDate lastDay = parseDay("to", to);
        if (lastDay.isBefore(firstDay)) {
            throw new FieldValidationException("to", "The end date cannot be before the start date");
        }
        if (ChronoUnit.DAYS.between(firstDay, lastDay) >= MAX_DAYS) {
            throw new FieldValidationException("to", "Choose at most one year");
        }
        Instant start = firstDay.atStartOfDay(InvoiceNumbers.STORE_ZONE).toInstant();
        // The day after the last one, so everything on the last day is in the range.
        Instant end = lastDay.plusDays(1).atStartOfDay(InvoiceNumbers.STORE_ZONE).toInstant();
        String zone = InvoiceNumbers.STORE_ZONE.getId();

        Map<LocalDate, Object[]> sales = byDay(report.salesPerDay(start, end, zone));
        Map<LocalDate, Object[]> refunds = byDay(report.refundsPerDay(start, end, zone));

        List<SalesReport.Day> days = new ArrayList<>();
        BigDecimal revenueTotal = BigDecimal.ZERO;
        BigDecimal refundTotal = BigDecimal.ZERO;
        BigDecimal costTotal = BigDecimal.ZERO;
        long orderTotal = 0;
        for (LocalDate day = firstDay; !day.isAfter(lastDay); day = day.plusDays(1)) {
            Object[] sale = sales.get(day);
            Object[] refund = refunds.get(day);
            BigDecimal revenue = sale == null ? BigDecimal.ZERO : amount(sale[1]);
            BigDecimal refunded = refund == null ? BigDecimal.ZERO : amount(refund[1]);
            BigDecimal cost = (sale == null ? BigDecimal.ZERO : amount(sale[2]))
                    .subtract(refund == null ? BigDecimal.ZERO : amount(refund[2]));
            long orders = sale == null ? 0 : ((Number) sale[3]).longValue();

            days.add(new SalesReport.Day(day, revenue, refunded, cost, revenue.subtract(refunded).subtract(cost),
                    orders));
            revenueTotal = revenueTotal.add(revenue);
            refundTotal = refundTotal.add(refunded);
            costTotal = costTotal.add(cost);
            orderTotal += orders;
        }
        SalesReport.Figures totals = new SalesReport.Figures(revenueTotal, refundTotal, costTotal,
                revenueTotal.subtract(refundTotal).subtract(costTotal), orderTotal);
        return new SalesReport(firstDay, lastDay, totals, days);
    }

    private static Map<LocalDate, Object[]> byDay(List<Object[]> rows) {
        Map<LocalDate, Object[]> map = new HashMap<>();
        for (Object[] row : rows) {
            map.put(LocalDate.parse(row[0].toString()), row);
        }
        return map;
    }

    /** SUM of NUMERIC columns is a BigDecimal; anything else numeric is converted, null is 0. */
    private static BigDecimal amount(Object value) {
        if (value == null) {
            return BigDecimal.ZERO;
        }
        if (value instanceof BigDecimal decimal) {
            return decimal.setScale(2, RoundingMode.HALF_UP);
        }
        return new BigDecimal(value.toString()).setScale(2, RoundingMode.HALF_UP);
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
