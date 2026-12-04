package com.cs308.store.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

/** SCRUM-40: an order only moves forward, one step at a time. */
class OrderStatusChangeTest {

    private static Order newOrder() {
        return new Order(7L, new BigDecimal("200.00"), "Tuzla, Istanbul", "Tuzla, Istanbul", "4242", "PAY-1");
    }

    @Test
    void processingMovesToInTransit() {
        Order order = newOrder();

        order.advanceTo(OrderStatus.IN_TRANSIT);

        assertThat(order.getStatus()).isEqualTo(OrderStatus.IN_TRANSIT);
        assertThat(order.getDeliveredAt()).isNull();
    }

    @Test
    void inTransitMovesToDeliveredAndRecordsWhen() {
        Order order = newOrder();
        order.advanceTo(OrderStatus.IN_TRANSIT);

        order.advanceTo(OrderStatus.DELIVERED);

        assertThat(order.getStatus()).isEqualTo(OrderStatus.DELIVERED);
        assertThat(order.getDeliveredAt()).isNotNull();
        assertThat(order.getUpdatedAt()).isEqualTo(order.getDeliveredAt());
    }

    @Test
    void aStepCannotBeSkipped() {
        Order order = newOrder();

        assertThatThrownBy(() -> order.advanceTo(OrderStatus.DELIVERED)).isInstanceOf(IllegalStateException.class);
        assertThat(order.getStatus()).isEqualTo(OrderStatus.PROCESSING);
    }

    @Test
    void anOrderCannotGoBack() {
        Order order = newOrder();
        order.advanceTo(OrderStatus.IN_TRANSIT);

        assertThatThrownBy(() -> order.advanceTo(OrderStatus.PROCESSING)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void deliveredAndCancelledOrdersHaveNoNextStatus() {
        assertThat(OrderStatus.PROCESSING.next()).isEqualTo(OrderStatus.IN_TRANSIT);
        assertThat(OrderStatus.IN_TRANSIT.next()).isEqualTo(OrderStatus.DELIVERED);
        assertThat(OrderStatus.DELIVERED.next()).isNull();
        assertThat(OrderStatus.CANCELLED.next()).isNull();
    }
}
