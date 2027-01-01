package com.cs308.store.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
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
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.test.util.ReflectionTestUtils;

import com.cs308.store.common.PageResponse;

/** SCRUM-39: the customer's order history. */
class OrderHistoryServiceTest {

    private static final long CUSTOMER = 7L;

    private OrderRepository orders;
    private OrderItemRepository orderItems;
    private InvoiceRepository invoices;
    private ReturnRequestRepository returns;
    private OrderHistoryService service;

    @BeforeEach
    void setUp() {
        orders = mock(OrderRepository.class);
        orderItems = mock(OrderItemRepository.class);
        invoices = mock(InvoiceRepository.class);
        returns = mock(ReturnRequestRepository.class);
        service = new OrderHistoryService(orders, orderItems, invoices, returns);
    }

    private static Order order(long id, String total, OrderStatus status) {
        Order order = new Order(CUSTOMER, new BigDecimal(total), "Tuzla, Istanbul", "Tuzla, Istanbul", "4242", "PAY-" + id);
        ReflectionTestUtils.setField(order, "id", id);
        ReflectionTestUtils.setField(order, "status", status);
        return order;
    }

    private static OrderItem line(long id, long orderId, String name, int quantity, String unitPrice) {
        OrderItem item = new OrderItem(orderId, 100L + id, quantity, new BigDecimal(unitPrice), BigDecimal.ZERO,
                new BigDecimal("1.00"), name, "M / Black");
        ReflectionTestUtils.setField(item, "id", id);
        return item;
    }

    @Test
    void listsOnlyTheGivenCustomersOrdersNewestFirst() {
        given(orders.findByUserId(eq(CUSTOMER), any(Pageable.class))).willReturn(new PageImpl<>(List.of()));

        service.mine(CUSTOMER, 0, 10);

        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(orders).findByUserId(eq(CUSTOMER), pageable.capture());
        assertThat(pageable.getValue().getSort()).isEqualTo(OrderHistoryService.NEWEST_FIRST);
    }

    @Test
    void eachOrderCarriesItsOwnLines() {
        Order newer = order(2L, "300.00", OrderStatus.PROCESSING);
        Order older = order(1L, "150.00", OrderStatus.DELIVERED);
        ReflectionTestUtils.setField(older, "deliveredAt", Instant.parse("2026-11-20T10:00:00Z"));
        given(orders.findByUserId(eq(CUSTOMER), any(Pageable.class)))
                .willReturn(new PageImpl<>(List.of(newer, older), PageRequest.of(0, 10), 2));
        given(orderItems.findByOrderIdInOrderByIdAsc(List.of(2L, 1L))).willReturn(List.of(
                line(10L, 1L, "Basic Tee", 1, "150.00"),
                line(11L, 2L, "Hoodie", 1, "200.00"),
                line(12L, 2L, "Socks", 2, "50.00")));

        PageResponse<OrderSummary> page = service.mine(CUSTOMER, 0, 10);

        assertThat(page.totalElements()).isEqualTo(2);
        OrderSummary first = page.content().get(0);
        assertThat(first.id()).isEqualTo(2L);
        assertThat(first.status()).isEqualTo(OrderStatus.PROCESSING);
        assertThat(first.deliveredAt()).isNull();
        assertThat(first.items()).extracting(OrderSummary.Line::productName).containsExactly("Hoodie", "Socks");
        assertThat(first.items().get(1).lineTotal()).isEqualByComparingTo("100.00");

        OrderSummary second = page.content().get(1);
        assertThat(second.status()).isEqualTo(OrderStatus.DELIVERED);
        assertThat(second.deliveredAt()).isEqualTo(Instant.parse("2026-11-20T10:00:00Z"));
        assertThat(second.items()).extracting(OrderSummary.Line::productName).containsExactly("Basic Tee");
    }

    /** SCRUM-36 is merged, so each order links to its invoice; old orders without one get null. */
    @Test
    void eachOrderCarriesItsInvoiceNumber() {
        Order withInvoice = order(2L, "300.00", OrderStatus.PROCESSING);
        Order withoutInvoice = order(1L, "150.00", OrderStatus.DELIVERED);
        given(orders.findByUserId(eq(CUSTOMER), any(Pageable.class)))
                .willReturn(new PageImpl<>(List.of(withInvoice, withoutInvoice), PageRequest.of(0, 10), 2));
        given(orderItems.findByOrderIdInOrderByIdAsc(any())).willReturn(List.of());
        given(invoices.findByOrderIdIn(List.of(2L, 1L)))
                .willReturn(List.of(new Invoice(2L, "INV-2026-000002", new BigDecimal("300.00"))));

        PageResponse<OrderSummary> page = service.mine(CUSTOMER, 0, 10);

        assertThat(page.content()).extracting(OrderSummary::invoiceNumber).containsExactly("INV-2026-000002", null);
    }

    /** SCRUM-66: the page shows the return button and the returns from these two fields. */
    @Test
    void eachLineSaysWhatCanStillBeReturned() {
        Order delivered = order(2L, "300.00", OrderStatus.DELIVERED);
        Order processing = order(1L, "150.00", OrderStatus.PROCESSING);
        OrderItem socks = line(12L, 2L, "Socks", 3, "50.00");
        ReturnRequest refunded = new ReturnRequest(socks, 1, null);
        ReflectionTestUtils.setField(refunded, "id", 3L);
        ReflectionTestUtils.setField(refunded, "status", ReturnStatus.REFUNDED);
        given(orders.findByUserId(eq(CUSTOMER), any(Pageable.class)))
                .willReturn(new PageImpl<>(List.of(delivered, processing), PageRequest.of(0, 10), 2));
        given(orderItems.findByOrderIdInOrderByIdAsc(any()))
                .willReturn(List.of(line(10L, 1L, "Basic Tee", 1, "150.00"), socks));
        given(returns.findByOrderItemIdInOrderByIdAsc(List.of(10L, 12L)))
                .willReturn(List.of(refunded));
        given(invoices.findByReturnRequestIdIn(List.of(3L)))
                .willReturn(List.of(Invoice.forReturn(2L, refunded, null)));

        PageResponse<OrderSummary> page = service.mine(CUSTOMER, 0, 10);

        OrderSummary.Line deliveredLine = page.content().get(0).items().get(0);
        assertThat(deliveredLine.orderItemId()).isEqualTo(12L);
        assertThat(deliveredLine.returnableQuantity()).isEqualTo(2);
        assertThat(deliveredLine.returns()).extracting(ReturnSummary::status).containsExactly(ReturnStatus.REFUNDED);
        assertThat(deliveredLine.returns().get(0).invoiceNumber()).startsWith("RET-").endsWith("-000003");
        assertThat(page.content().get(1).items().get(0).returnableQuantity()).isZero();
    }

    @Test
    void customerWithoutOrdersGetsAnEmptyPageWithoutLoadingLines() {
        given(orders.findByUserId(eq(CUSTOMER), any(Pageable.class))).willReturn(new PageImpl<>(List.of()));

        PageResponse<OrderSummary> page = service.mine(CUSTOMER, 0, 10);

        assertThat(page.content()).isEmpty();
        verify(orderItems, never()).findByOrderIdInOrderByIdAsc(any());
        verify(invoices, never()).findByOrderIdIn(any());
    }

    @Test
    void pageAndSizeOutsideTheLimitsAreClamped() {
        given(orders.findByUserId(anyLong(), any(Pageable.class))).willReturn(new PageImpl<>(List.of()));

        service.mine(CUSTOMER, -3, 500);

        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(orders).findByUserId(eq(CUSTOMER), pageable.capture());
        assertThat(pageable.getValue().getPageNumber()).isZero();
        assertThat(pageable.getValue().getPageSize()).isEqualTo(OrderHistoryService.MAX_PAGE_SIZE);
    }
}
