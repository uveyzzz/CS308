package com.cs308.store.order;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Revenue and profit/loss between two days (SCRUM-67, requirement 11).
 * For a day and for the totals:
 *   revenue  what customers paid for orders placed that day (cancelled orders not counted)
 *   refunds  money given back that day for returned items (SCRUM-66)
 *   cost     what the sold items cost us, minus the cost of items returned that day
 *   profit   revenue - refunds - cost; negative means a loss
 * days has every day of the range, also the days without sales, so a chart has no gaps.
 */
public record SalesReport(LocalDate from, LocalDate to, Figures totals, List<Day> days) {

    public record Figures(BigDecimal revenue, BigDecimal refunds, BigDecimal cost, BigDecimal profit, long orders) {
    }

    public record Day(LocalDate date, BigDecimal revenue, BigDecimal refunds, BigDecimal cost, BigDecimal profit,
            long orders) {
    }
}
