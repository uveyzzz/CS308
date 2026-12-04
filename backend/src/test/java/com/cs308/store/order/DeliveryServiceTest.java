package com.cs308.store.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.test.util.ReflectionTestUtils;

import com.cs308.store.common.ConflictException;
import com.cs308.store.common.NotFoundException;

class DeliveryServiceTest {

    private OrderRepository orders;
    private OrderItemRepository orderItems;
    private DeliveryService service;

    @BeforeEach
    void setUp() {
        orders = mock(OrderRepository.class);
        orderItems = mock(OrderItemRepository.class);
        service = new DeliveryService(orders, orderItems);
    }

    /** An order with id 5 in the given status. The status is set directly to skip the earlier steps. */
    private static Order order(OrderStatus status) {
        Order order = new Order(7L, new BigDecimal("200.00"), "Tuzla, Istanbul", "Tuzla, Istanbul", "4242", "PAY-1");
        ReflectionTestUtils.setField(order, "id", 5L);
        ReflectionTestUtils.setField(order, "status", status);
        return order;
    }

    @Test
    void movesAnOrderToTheNextStatus() {
        given(orders.findWithLockById(5L)).willReturn(Optional.of(order(OrderStatus.PROCESSING)));

        Order changed = service.changeStatus(5L, OrderStatus.IN_TRANSIT);

        assertThat(changed.getStatus()).isEqualTo(OrderStatus.IN_TRANSIT);
    }

    @Test
    void deliveringRecordsTheDeliveryTime() {
        given(orders.findWithLockById(5L)).willReturn(Optional.of(order(OrderStatus.IN_TRANSIT)));

        Order changed = service.changeStatus(5L, OrderStatus.DELIVERED);

        assertThat(changed.getStatus()).isEqualTo(OrderStatus.DELIVERED);
        assertThat(changed.getDeliveredAt()).isNotNull();
    }

    @Test
    void skippingAStepIsAConflictAndChangesNothing() {
        Order order = order(OrderStatus.PROCESSING);
        given(orders.findWithLockById(5L)).willReturn(Optional.of(order));

        assertThatThrownBy(() -> service.changeStatus(5L, OrderStatus.DELIVERED))
                .isInstanceOf(ConflictException.class)
                .hasMessage("An order in PROCESSING cannot move to DELIVERED");
        assertThat(order.getStatus()).isEqualTo(OrderStatus.PROCESSING);
    }

    @Test
    void deliveredOrderCannotMoveBack() {
        given(orders.findWithLockById(5L)).willReturn(Optional.of(order(OrderStatus.DELIVERED)));

        assertThatThrownBy(() -> service.changeStatus(5L, OrderStatus.IN_TRANSIT))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void cancelledOrderIsAConflict() {
        given(orders.findWithLockById(5L)).willReturn(Optional.of(order(OrderStatus.CANCELLED)));

        assertThatThrownBy(() -> service.changeStatus(5L, OrderStatus.IN_TRANSIT))
                .isInstanceOf(ConflictException.class)
                .hasMessage("This order was cancelled");
    }

    @Test
    void unknownOrderIsNotFound() {
        given(orders.findWithLockById(99L)).willReturn(Optional.empty());

        assertThatThrownBy(() -> service.changeStatus(99L, OrderStatus.IN_TRANSIT))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    void filterChoosesWhichStatusesAreListed() {
        given(orderItems.findDeliveries(any(), any(Pageable.class))).willReturn(new PageImpl<>(List.of()));

        service.deliveries(false, 0, 20);
        service.deliveries(true, 0, 20);
        service.deliveries(null, 0, 20);

        verify(orderItems).findDeliveries(eq(DeliveryService.OPEN), any(Pageable.class));
        verify(orderItems).findDeliveries(eq(DeliveryService.COMPLETED), any(Pageable.class));
        verify(orderItems).findDeliveries(eq(DeliveryService.ALL), any(Pageable.class));
    }

    @Test
    void pageAndSizeOutsideTheLimitsAreClamped() {
        given(orderItems.findDeliveries(any(), any(Pageable.class))).willReturn(new PageImpl<>(List.of()));

        service.deliveries(null, -1, 500);

        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(orderItems).findDeliveries(any(), pageable.capture());
        assertThat(pageable.getValue().getPageNumber()).isZero();
        assertThat(pageable.getValue().getPageSize()).isEqualTo(DeliveryService.MAX_PAGE_SIZE);
    }
}
