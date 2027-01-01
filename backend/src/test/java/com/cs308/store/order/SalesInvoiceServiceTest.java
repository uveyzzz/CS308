package com.cs308.store.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import com.cs308.store.common.FieldValidationException;
import com.cs308.store.common.PageResponse;

/** SCRUM-63: which invoices the sales manager's date range covers. */
class SalesInvoiceServiceTest {

    private static final SalesInvoiceRow ROW = new SalesInvoiceRow(3L, "INV-2026-000042",
            Instant.parse("2026-12-05T09:30:00Z"), 42L, "Ali Veli", "ali@test.com", new BigDecimal("279.80"),
            OrderStatus.IN_TRANSIT, InvoiceType.SALE);

    private InvoiceRepository invoices;
    private SalesInvoiceService service;

    @BeforeEach
    void setUp() {
        invoices = mock(InvoiceRepository.class);
        service = new SalesInvoiceService(invoices);
        given(invoices.findIssuedBetween(any(), any(), anyBoolean(), anyBoolean(), any())).willAnswer(call -> new PageImpl<>(List.of(ROW),
                call.getArgument(4, Pageable.class), 1));
    }

    @Test
    void bothDaysAreIncludedInTheStoresTimeZone() {
        service.invoices("2026-12-01", "2026-12-31", null, 0, 20);

        ArgumentCaptor<Instant> from = ArgumentCaptor.forClass(Instant.class);
        ArgumentCaptor<Instant> to = ArgumentCaptor.forClass(Instant.class);
        verify(invoices).findIssuedBetween(from.capture(), to.capture(), anyBoolean(), anyBoolean(), any());
        // Midnight in Istanbul (UTC+3) is 21:00 UTC the day before.
        assertThat(from.getValue()).isEqualTo(Instant.parse("2026-11-30T21:00:00Z"));
        // The end is the start of the day after the last day, so all of 31 December is in.
        assertThat(to.getValue()).isEqualTo(Instant.parse("2026-12-31T21:00:00Z"));
    }

    @Test
    void oneDayCoversThatWholeDay() {
        service.invoices("2026-12-05", "2026-12-05", null, 0, 20);

        ArgumentCaptor<Instant> from = ArgumentCaptor.forClass(Instant.class);
        ArgumentCaptor<Instant> to = ArgumentCaptor.forClass(Instant.class);
        verify(invoices).findIssuedBetween(from.capture(), to.capture(), anyBoolean(), anyBoolean(), any());
        assertThat(to.getValue()).isEqualTo(from.getValue().plusSeconds(24 * 60 * 60));
    }

    @Test
    void returnsTheRowsAsAPage() {
        PageResponse<SalesInvoiceRow> page = service.invoices("2026-12-01", "2026-12-31", null, 0, 20);

        assertThat(page.content()).containsExactly(ROW);
        assertThat(page.totalElements()).isEqualTo(1);
    }

    @Test
    void pageSizeIsCappedAndANegativePageStartsAtTheFirst() {
        service.invoices("2026-12-01", "2026-12-31", null, -3, 1000);

        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(invoices).findIssuedBetween(any(), any(), anyBoolean(), anyBoolean(), pageable.capture());
        assertThat(pageable.getValue().getPageNumber()).isZero();
        assertThat(pageable.getValue().getPageSize()).isEqualTo(SalesInvoiceService.MAX_PAGE_SIZE);
    }

    @Test
    void anEndBeforeTheStartIsRejectedOnTheEndDate() {
        assertThatThrownBy(() -> service.invoices("2026-12-10", "2026-12-01", null, 0, 20))
                .isInstanceOf(FieldValidationException.class)
                .hasMessage("The end date cannot be before the start date")
                .extracting("field").isEqualTo("to");
        verify(invoices, never()).findIssuedBetween(any(), any(), anyBoolean(), anyBoolean(), any());
    }

    @Test
    void aMissingOrUnreadableDateIsRejectedOnItsField() {
        assertThatThrownBy(() -> service.invoices(null, "2026-12-01", null, 0, 20))
                .isInstanceOf(FieldValidationException.class)
                .extracting("field").isEqualTo("from");
        assertThatThrownBy(() -> service.invoices("2026-12-01", "31/12/2026", null, 0, 20))
                .isInstanceOf(FieldValidationException.class)
                .hasMessage("Use a date like 2026-12-01")
                .extracting("field").isEqualTo("to");
        verify(invoices, never()).findIssuedBetween(any(), any(), anyBoolean(), anyBoolean(), any());
    }

    /** SCRUM-76: no type lists both kinds, a type only its own. */
    @ParameterizedTest
    @CsvSource({ ", true, true", "SALE, true, false", "RETURN, false, true" })
    void theTypeChoosesTheKindOfInvoice(String type, boolean sales, boolean returns) {
        service.invoices("2026-12-01", "2026-12-31", type, 0, 20);

        verify(invoices).findIssuedBetween(any(), any(), eq(sales), eq(returns), any());
    }

    @Test
    void anUnknownTypeIsRejected() {
        assertThatThrownBy(() -> service.invoices("2026-12-01", "2026-12-31", "GIFT", 0, 20))
                .isInstanceOf(FieldValidationException.class)
                .extracting("field").isEqualTo("type");
    }
}
