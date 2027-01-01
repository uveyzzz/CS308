package com.cs308.store.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.cs308.store.common.FieldValidationException;

/** SCRUM-67: revenue, refunds, cost and profit per day for the sales manager. */
class SalesReportServiceTest {

    private SalesReportRepository repository;
    private SalesReportService service;

    @BeforeEach
    void setUp() {
        repository = mock(SalesReportRepository.class);
        service = new SalesReportService(repository);
    }

    private static Object[] row(String day, String first, String second, long count) {
        return new Object[] {day, new BigDecimal(first), new BigDecimal(second), count};
    }

    @Test
    void sumsSalesAndRefundsPerDayAndInTotal() {
        given(repository.salesPerDay(any(), any(), any())).willReturn(List.of(
                row("2026-12-01", "200.00", "80.00", 1),
                row("2026-12-03", "50.00", "30.00", 1)));
        given(repository.refundsPerDay(any(), any(), any())).willReturn(List.<Object[]>of(
                row("2026-12-04", "100.00", "40.00", 1)));

        SalesReport report = service.report("2026-12-01", "2026-12-04");

        assertThat(report.days()).extracting(SalesReport.Day::date).containsExactly(
                LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 2), LocalDate.of(2026, 12, 3),
                LocalDate.of(2026, 12, 4));
        SalesReport.Day first = report.days().get(0);
        assertThat(first.revenue()).isEqualByComparingTo("200.00");
        assertThat(first.cost()).isEqualByComparingTo("80.00");
        assertThat(first.profit()).isEqualByComparingTo("120.00");
        // A day without sales is still in the list, with zeros, so the chart has no gap.
        assertThat(report.days().get(1).revenue()).isEqualByComparingTo("0");
        assertThat(report.days().get(1).orders()).isZero();
        // The refund day: money back, and the returned item's cost is no longer a cost.
        SalesReport.Day refundDay = report.days().get(3);
        assertThat(refundDay.refunds()).isEqualByComparingTo("100.00");
        assertThat(refundDay.cost()).isEqualByComparingTo("-40.00");
        assertThat(refundDay.profit()).isEqualByComparingTo("-60.00");

        assertThat(report.totals().revenue()).isEqualByComparingTo("250.00");
        assertThat(report.totals().refunds()).isEqualByComparingTo("100.00");
        assertThat(report.totals().cost()).isEqualByComparingTo("70.00");
        assertThat(report.totals().profit()).isEqualByComparingTo("80.00");
        assertThat(report.totals().orders()).isEqualTo(2);
    }

    @Test
    void showsALossWhenRefundsAndCostsAreHigherThanSales() {
        given(repository.salesPerDay(any(), any(), any())).willReturn(List.<Object[]>of(row("2026-12-02", "50.00", "30.00", 1)));
        given(repository.refundsPerDay(any(), any(), any())).willReturn(List.<Object[]>of(row("2026-12-02", "100.00", "20.00", 1)));

        SalesReport report = service.report("2026-12-02", "2026-12-02");

        assertThat(report.totals().profit()).isEqualByComparingTo("-60.00");
    }

    @Test
    void usesWholeDaysInIstanbul() {
        given(repository.salesPerDay(any(), any(), any())).willReturn(List.of());
        given(repository.refundsPerDay(any(), any(), any())).willReturn(List.of());

        service.report("2026-12-01", "2026-12-31");

        // Midnight in Istanbul (UTC+3) is 21:00 UTC the day before.
        verify(repository).salesPerDay(Instant.parse("2026-11-30T21:00:00Z"), Instant.parse("2026-12-31T21:00:00Z"),
                "Europe/Istanbul");
    }

    @Test
    void rejectsMissingWrongOrReversedDates() {
        assertThatThrownBy(() -> service.report("", "2026-12-31"))
                .isInstanceOf(FieldValidationException.class).hasMessage("Choose a date");
        assertThatThrownBy(() -> service.report("01.12.2026", "2026-12-31"))
                .isInstanceOf(FieldValidationException.class).hasMessage("Use a date like 2026-12-01");
        assertThatThrownBy(() -> service.report("2026-12-31", "2026-12-01"))
                .isInstanceOf(FieldValidationException.class)
                .hasMessage("The end date cannot be before the start date");
        assertThatThrownBy(() -> service.report("2025-01-01", "2026-12-31"))
                .isInstanceOf(FieldValidationException.class).hasMessage("Choose at most one year");
        verify(repository, never()).salesPerDay(any(), any(), any());
    }
}
