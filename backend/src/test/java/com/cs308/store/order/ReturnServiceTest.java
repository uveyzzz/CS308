package com.cs308.store.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageImpl;
import org.springframework.test.util.ReflectionTestUtils;

import com.cs308.store.catalog.ProductVariantRepository;
import com.cs308.store.common.ConflictException;
import com.cs308.store.common.FieldValidationException;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.payment.PaymentGateway;

/** SCRUM-66: asking for a return, deciding on it and refunding it. */
class ReturnServiceTest {

    private static final long USER = 7L;
    private static final long ORDER = 5L;
    private static final long ITEM = 9L;
    private static final long VARIANT = 10L;
    private static final long RETURN = 3L;

    private ReturnRequestRepository returns;
    private OrderRepository orders;
    private OrderItemRepository orderItems;
    private InvoiceRepository invoices;
    private ProductVariantRepository variants;
    private PaymentGateway bank;
    private ApplicationEventPublisher events;
    private ReturnService service;

    private Order order;
    private OrderItem item;

    @BeforeEach
    void setUp() {
        returns = mock(ReturnRequestRepository.class);
        orders = mock(OrderRepository.class);
        orderItems = mock(OrderItemRepository.class);
        invoices = mock(InvoiceRepository.class);
        variants = mock(ProductVariantRepository.class);
        bank = mock(PaymentGateway.class);
        events = mock(ApplicationEventPublisher.class);
        service = new ReturnService(returns, orders, orderItems, invoices, variants, bank, events);

        order = new Order(USER, new BigDecimal("240.00"), "Tuzla, Istanbul", "Tuzla, Istanbul", "4242", "PAY-1");
        ReflectionTestUtils.setField(order, "id", ORDER);
        ReflectionTestUtils.setField(order, "status", OrderStatus.DELIVERED);
        // 3 items bought at 80.00 each, during a 20% discount on a price of 100.00.
        item = new OrderItem(ORDER, VARIANT, 3, new BigDecimal("80.00"), new BigDecimal("20.00"),
                new BigDecimal("40.00"), "Basic Tee", "M / Black");
        ReflectionTestUtils.setField(item, "id", ITEM);

        given(orders.findWithLockByIdAndUserId(ORDER, USER)).willReturn(Optional.of(order));
        given(orders.findById(ORDER)).willReturn(Optional.of(order));
        given(orderItems.findByOrderId(ORDER)).willReturn(List.of(item));
        given(orderItems.findById(ITEM)).willReturn(Optional.of(item));
        given(returns.save(any(ReturnRequest.class))).willAnswer(call -> call.getArgument(0));
        given(invoices.findByOrderId(ORDER)).willReturn(Optional.of(
                new Invoice(ORDER, "INV-2026-000005", new BigDecimal("240.00"), "12345678901")));
        given(invoices.save(any(Invoice.class))).willAnswer(call -> call.getArgument(0));
        given(bank.refund(anyString(), any())).willReturn("MOCK-REFUND-1");
    }

    private void bought(Duration ago) {
        ReflectionTestUtils.setField(order, "createdAt", Instant.now().minus(ago));
    }

    private ReturnRequest stored(int quantity, ReturnStatus status) {
        ReturnRequest request = new ReturnRequest(item, quantity, null);
        ReflectionTestUtils.setField(request, "id", RETURN);
        ReflectionTestUtils.setField(request, "status", status);
        given(returns.findWithLockById(RETURN)).willReturn(Optional.of(request));
        return request;
    }

    private ReturnSummary ask(int quantity) {
        return service.request(USER, ORDER, new NewReturnRequest(ITEM, quantity, " Too small "));
    }

    // The customer asks.

    @Test
    void refundIsThePricePaidWithTheDiscountOfThatDay() {
        ReturnSummary result = ask(2);

        assertThat(result.status()).isEqualTo(ReturnStatus.REQUESTED);
        assertThat(result.quantity()).isEqualTo(2);
        // 2 x 80.00, not 2 x 100.00
        assertThat(result.refundAmount()).isEqualByComparingTo("160.00");
    }

    @Test
    void askingMovesNoStockAndNoMoney() {
        ask(1);

        verify(variants, never()).increaseStock(anyLong(), anyInt());
        verify(bank, never()).refund(anyString(), any());
    }

    @ParameterizedTest
    @EnumSource(value = OrderStatus.class, names = "DELIVERED", mode = EnumSource.Mode.EXCLUDE)
    void onlyDeliveredOrdersCanBeReturned(OrderStatus status) {
        ReflectionTestUtils.setField(order, "status", status);

        assertThatThrownBy(() -> ask(1)).isInstanceOf(ConflictException.class)
                .hasMessage("Only products of a delivered order can be returned");
        verify(returns, never()).save(any());
    }

    @Test
    void theLastMomentOfDay30IsStillAllowed() {
        bought(Duration.ofDays(30).minusMinutes(1));

        assertThat(ask(1).status()).isEqualTo(ReturnStatus.REQUESTED);
    }

    /** The days count from the purchase: a late delivery does not make the time longer. */
    @Test
    void after30DaysItIsTooLateEvenIfTheDeliveryWasYesterday() {
        bought(Duration.ofDays(30).plusMinutes(1));
        ReflectionTestUtils.setField(order, "deliveredAt", Instant.now().minus(Duration.ofDays(1)));

        assertThatThrownBy(() -> ask(1)).isInstanceOf(ConflictException.class)
                .hasMessage("Products can be returned within 30 days of the purchase");
    }

    @Test
    void earlierReturnsOfTheLineCountButRejectedOnesDoNot() {
        ReturnRequest open = new ReturnRequest(item, 2, null);
        ReturnRequest rejected = new ReturnRequest(item, 3, null);
        rejected.decide(ReturnStatus.REJECTED);
        given(returns.findByOrderItemIdInOrderByIdAsc(List.of(ITEM))).willReturn(List.of(open, rejected));

        assertThat(ask(1).quantity()).isEqualTo(1);
        assertThatThrownBy(() -> ask(2)).isInstanceOf(FieldValidationException.class)
                .hasMessage("You can return at most 1");
    }

    @Test
    void nothingIsLeftWhenTheWholeLineWasReturned() {
        given(returns.findByOrderItemIdInOrderByIdAsc(List.of(ITEM)))
                .willReturn(List.of(new ReturnRequest(item, 3, null)));

        assertThatThrownBy(() -> ask(1)).isInstanceOf(ConflictException.class)
                .hasMessage("A return was already requested for this product");
    }

    @Test
    void someoneElsesOrderIsNotFound() {
        assertThatThrownBy(() -> service.request(8L, ORDER, new NewReturnRequest(ITEM, 1, null)))
                .isInstanceOf(NotFoundException.class).hasMessage("Order not found");
    }

    @Test
    void aLineOfAnotherOrderIsNotFound() {
        assertThatThrownBy(() -> service.request(USER, ORDER, new NewReturnRequest(99L, 1, null)))
                .isInstanceOf(NotFoundException.class).hasMessage("This product is not in the order");
    }

    // The sales manager decides.

    @Test
    void approvingMovesNoStockAndNoMoneyYet() {
        ReturnRequest request = stored(2, ReturnStatus.REQUESTED);

        service.changeStatus(RETURN, ReturnStatus.APPROVED);

        assertThat(request.getStatus()).isEqualTo(ReturnStatus.APPROVED);
        assertThat(request.getDecidedAt()).isNotNull();
        verify(variants, never()).increaseStock(anyLong(), anyInt());
        verify(bank, never()).refund(anyString(), any());
        verify(events).publishEvent(new ReturnStatusChangedEvent(RETURN, ReturnStatus.APPROVED));
    }

    @Test
    void refundGivesBackTheStockAndTheMoney() {
        ReturnRequest request = stored(2, ReturnStatus.APPROVED);

        ReturnSummary result = service.changeStatus(RETURN, ReturnStatus.REFUNDED);

        verify(variants).increaseStock(VARIANT, 2);
        verify(bank).refund("PAY-1", new BigDecimal("160.00"));
        assertThat(result.status()).isEqualTo(ReturnStatus.REFUNDED);
        assertThat(result.refundedAt()).isNotNull();
        assertThat(request.getRefundRef()).isEqualTo("MOCK-REFUND-1");
        verify(events).publishEvent(new ReturnStatusChangedEvent(RETURN, ReturnStatus.REFUNDED));
    }

    /** SCRUM-76: a refund has its own invoice, like a sale. */
    @Test
    void refundCreatesAReturnInvoice() {
        stored(2, ReturnStatus.APPROVED);

        ReturnSummary result = service.changeStatus(RETURN, ReturnStatus.REFUNDED);

        ArgumentCaptor<Invoice> saved = ArgumentCaptor.forClass(Invoice.class);
        verify(invoices).save(saved.capture());
        Invoice invoice = saved.getValue();
        assertThat(invoice.getType()).isEqualTo(InvoiceType.RETURN);
        assertThat(invoice.getOrderId()).isEqualTo(ORDER);
        assertThat(invoice.getReturnRequestId()).isEqualTo(RETURN);
        assertThat(invoice.getTotalAmount()).isEqualByComparingTo("160.00");
        // The tax ID of the sales invoice, not of today's profile.
        assertThat(invoice.getCustomerTaxId()).isEqualTo("12345678901");
        assertThat(result.invoiceNumber()).isEqualTo(invoice.getInvoiceNumber()).startsWith("RET-");
    }

    @Test
    void approvingCreatesNoInvoice() {
        stored(1, ReturnStatus.REQUESTED);

        assertThat(service.changeStatus(RETURN, ReturnStatus.APPROVED).invoiceNumber()).isNull();
        verify(invoices, never()).save(any());
    }

    @Test
    void refundingTwicePaysOnce() {
        stored(1, ReturnStatus.APPROVED);

        service.changeStatus(RETURN, ReturnStatus.REFUNDED);
        assertThatThrownBy(() -> service.changeStatus(RETURN, ReturnStatus.REFUNDED))
                .isInstanceOf(ConflictException.class);

        verify(bank).refund(anyString(), any());
        verify(variants).increaseStock(VARIANT, 1);
    }

    @Test
    void aFailedRefundSendsNoMail() {
        stored(1, ReturnStatus.APPROVED);
        given(bank.refund(anyString(), any())).willThrow(new IllegalStateException("bank is down"));

        assertThatThrownBy(() -> service.changeStatus(RETURN, ReturnStatus.REFUNDED))
                .isInstanceOf(IllegalStateException.class);
        verify(events, never()).publishEvent(any(ReturnStatusChangedEvent.class));
    }

    @ParameterizedTest
    @CsvSource({ "REQUESTED, REFUNDED", "REQUESTED, REQUESTED", "APPROVED, REJECTED", "REJECTED, APPROVED",
            "REJECTED, REFUNDED", "REFUNDED, APPROVED" })
    void stepsCannotBeSkippedOrUndone(ReturnStatus from, ReturnStatus to) {
        ReturnRequest request = stored(1, from);

        assertThatThrownBy(() -> service.changeStatus(RETURN, to)).isInstanceOf(ConflictException.class);
        assertThat(request.getStatus()).isEqualTo(from);
        verify(bank, never()).refund(anyString(), any());
    }

    @Test
    void unknownReturnIsNotFound() {
        assertThatThrownBy(() -> service.changeStatus(99L, ReturnStatus.APPROVED))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    void openListHasOnlyReturnsThatWaitForTheManager() {
        given(returns.findRows(any(), any())).willReturn(new PageImpl<>(List.of()));

        service.list(true, 0, 20);
        service.list(false, 0, 20);

        verify(returns).findRows(eq(List.of(ReturnStatus.REQUESTED, ReturnStatus.APPROVED)), any());
        verify(returns).findRows(eq(List.of(ReturnStatus.REJECTED, ReturnStatus.REFUNDED)), any());
    }
}
