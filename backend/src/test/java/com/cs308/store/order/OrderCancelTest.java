package com.cs308.store.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.InOrder;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import com.cs308.store.catalog.ProductVariant;
import com.cs308.store.catalog.ProductVariantRepository;
import com.cs308.store.common.ConflictException;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.payment.PaymentGateway;
import com.cs308.store.user.UserRepository;

/** SCRUM-61: a customer cancels their own order while it is still processing. */
class OrderCancelTest {

    private static final long USER = 7L;
    private static final long ORDER = 5L;
    private static final long TEE_M = 10L;
    private static final long HOODIE = 11L;
    private static final long TEE_L = 12L;
    private static final long TEE_PRODUCT = 1L;
    private static final long HOODIE_PRODUCT = 2L;

    private OrderRepository orders;
    private OrderItemRepository orderItems;
    private ProductVariantRepository variants;
    private PaymentGateway paymentGateway;
    private OrderService service;

    @BeforeEach
    void setUp() {
        orders = mock(OrderRepository.class);
        orderItems = mock(OrderItemRepository.class);
        variants = mock(ProductVariantRepository.class);
        paymentGateway = mock(PaymentGateway.class);
        service = new OrderService(orders, orderItems, mock(InvoiceRepository.class), variants,
                paymentGateway, mock(ApplicationEventPublisher.class), mock(UserRepository.class));
    }

    /** The customer's order in the given status. The status is set directly to skip the earlier steps. */
    private Order orderIn(OrderStatus status) {
        Order order = new Order(USER, new BigDecimal("200.00"), "Tuzla, Istanbul", "Tuzla, Istanbul", "4242", "PAY-1");
        ReflectionTestUtils.setField(order, "id", ORDER);
        ReflectionTestUtils.setField(order, "status", status);
        given(orders.findWithLockByIdAndUserId(ORDER, USER)).willReturn(Optional.of(order));
        return order;
    }

    private static OrderItem line(long variantId, int quantity) {
        return new OrderItem(ORDER, variantId, quantity, new BigDecimal("50.00"), BigDecimal.ZERO,
                new BigDecimal("25.00"), "Product", "M / Black");
    }

    private static ProductVariant variant(long id, long productId) {
        ProductVariant variant = new ProductVariant(productId, "M", "Black", 3, "SKU-" + id);
        ReflectionTestUtils.setField(variant, "id", id);
        return variant;
    }

    private void nothingWasGivenBack() {
        verify(variants, never()).increaseStock(anyLong(), anyInt());
        verify(variants, never()).decreaseSalesCount(anyLong(), anyInt());
        verify(paymentGateway, never()).refund(any(), any());
    }

    @Test
    void processingOrderBecomesCancelled() {
        Order order = orderIn(OrderStatus.PROCESSING);

        OrderStatusResponse response = service.cancel(USER, ORDER);

        assertThat(order.getStatus()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(response).isEqualTo(new OrderStatusResponse(ORDER, OrderStatus.CANCELLED, null));
    }

    @Test
    void stockOfEveryLineGoesBackToItsOwnVariant() {
        orderIn(OrderStatus.PROCESSING);
        given(orderItems.findByOrderId(ORDER)).willReturn(List.of(line(TEE_M, 2), line(HOODIE, 1)));

        service.cancel(USER, ORDER);

        verify(variants).increaseStock(TEE_M, 2);
        verify(variants).increaseStock(HOODIE, 1);
    }

    @Test
    void salesCountGoesDownOncePerProductWithAllItsVariants() {
        orderIn(OrderStatus.PROCESSING);
        given(orderItems.findByOrderId(ORDER)).willReturn(List.of(line(TEE_M, 2), line(TEE_L, 3), line(HOODIE, 1)));
        given(variants.findAllById(any())).willReturn(List.of(
                variant(TEE_M, TEE_PRODUCT), variant(TEE_L, TEE_PRODUCT), variant(HOODIE, HOODIE_PRODUCT)));

        service.cancel(USER, ORDER);

        // Two sizes of the same tee: 2 + 3
        verify(variants).decreaseSalesCount(TEE_PRODUCT, 5);
        verify(variants).decreaseSalesCount(HOODIE_PRODUCT, 1);
    }

    @Test
    void rowsAreLockedInTheSameOrderAsWhenPlacingAnOrder() {
        orderIn(OrderStatus.PROCESSING);
        given(orderItems.findByOrderId(ORDER)).willReturn(List.of(line(HOODIE, 1), line(TEE_M, 1)));
        given(variants.findAllById(any())).willReturn(List.of(
                variant(HOODIE, HOODIE_PRODUCT), variant(TEE_M, TEE_PRODUCT)));

        service.cancel(USER, ORDER);

        InOrder order = inOrder(variants);
        order.verify(variants).increaseStock(TEE_M, 1);
        order.verify(variants).increaseStock(HOODIE, 1);
        order.verify(variants).decreaseSalesCount(TEE_PRODUCT, 1);
        order.verify(variants).decreaseSalesCount(HOODIE_PRODUCT, 1);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "IN_TRANSIT | This order is already on its way, so it cannot be cancelled",
            "DELIVERED  | This order was already delivered, so it cannot be cancelled",
            "CANCELLED  | This order is already cancelled" })
    void anyOtherStatusIsAConflictAndGivesNothingBack(OrderStatus status, String message) {
        Order order = orderIn(status);

        assertThatThrownBy(() -> service.cancel(USER, ORDER))
                .isInstanceOf(ConflictException.class)
                .hasMessage(message);
        assertThat(order.getStatus()).isEqualTo(status);
        nothingWasGivenBack();
    }

    @Test
    void cancellingTwiceGivesTheStockAndTheMoneyBackOnlyOnce() {
        orderIn(OrderStatus.PROCESSING);
        given(orderItems.findByOrderId(ORDER)).willReturn(List.of(line(TEE_M, 2)));

        service.cancel(USER, ORDER);
        assertThatThrownBy(() -> service.cancel(USER, ORDER)).isInstanceOf(ConflictException.class);

        // verify without a count means exactly once
        verify(variants).increaseStock(TEE_M, 2);
        verify(paymentGateway).refund("PAY-1", new BigDecimal("200.00"));
    }

    /** SCRUM-79: the bank is asked last, so nothing after it can fail once the money is back. */
    @Test
    void theFullAmountIsRefundedAfterTheStockWentBack() {
        orderIn(OrderStatus.PROCESSING);
        given(orderItems.findByOrderId(ORDER)).willReturn(List.of(line(TEE_M, 2)));
        given(variants.findAllById(any())).willReturn(List.of(variant(TEE_M, TEE_PRODUCT)));

        service.cancel(USER, ORDER);

        InOrder order = inOrder(variants, paymentGateway);
        order.verify(variants).increaseStock(TEE_M, 2);
        order.verify(variants).decreaseSalesCount(TEE_PRODUCT, 2);
        order.verify(paymentGateway).refund("PAY-1", new BigDecimal("200.00"));
    }

    /** SCRUM-79: the exception leaves cancel(), and that is what makes Spring roll everything back. */
    @Test
    void aFailedRefundStopsTheCancel() {
        orderIn(OrderStatus.PROCESSING);
        given(paymentGateway.refund(any(), any())).willThrow(new IllegalStateException("The bank is down"));

        assertThatThrownBy(() -> service.cancel(USER, ORDER))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("The bank is down");
    }

    @Test
    void someoneElsesOrderIsNotFound() {
        orderIn(OrderStatus.PROCESSING);
        long otherUser = 8L;

        assertThatThrownBy(() -> service.cancel(otherUser, ORDER))
                .isInstanceOf(NotFoundException.class)
                .hasMessage("Order not found");
        nothingWasGivenBack();
    }
}
