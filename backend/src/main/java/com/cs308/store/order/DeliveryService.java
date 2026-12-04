package com.cs308.store.order;

import java.util.List;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.common.ConflictException;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.common.PageResponse;

/** The product manager's side of orders, in the role of the delivery department (requirements 3, 12). */
@Service
public class DeliveryService {

    static final int MAX_PAGE_SIZE = 50;

    /** Not delivered yet. Cancelled orders never reach the delivery list. */
    static final List<OrderStatus> OPEN = List.of(OrderStatus.PROCESSING, OrderStatus.IN_TRANSIT);
    static final List<OrderStatus> COMPLETED = List.of(OrderStatus.DELIVERED);
    static final List<OrderStatus> ALL = List.of(OrderStatus.PROCESSING, OrderStatus.IN_TRANSIT, OrderStatus.DELIVERED);

    private final OrderRepository orders;
    private final OrderItemRepository orderItems;

    public DeliveryService(OrderRepository orders, OrderItemRepository orderItems) {
        this.orders = orders;
        this.orderItems = orderItems;
    }

    /** @param completed true: delivered only, false: not delivered yet, null: both. */
    @Transactional(readOnly = true)
    public PageResponse<DeliveryRow> deliveries(Boolean completed, int page, int size) {
        List<OrderStatus> statuses = completed == null ? ALL : completed ? COMPLETED : OPEN;
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
        return PageResponse.from(orderItems.findDeliveries(statuses, pageable), row -> row);
    }

    /**
     * Moves an order one step forward: PROCESSING to IN_TRANSIT to DELIVERED. The order row is
     * locked first, so if two managers press the button at once the second one waits, then sees
     * the new status and gets a 409 instead of moving the order twice.
     */
    @Transactional
    public Order changeStatus(long orderId, OrderStatus target) {
        Order order = orders.findWithLockById(orderId)
                .orElseThrow(() -> new NotFoundException("Order not found"));
        if (order.getStatus() == OrderStatus.CANCELLED) {
            throw new ConflictException("This order was cancelled");
        }
        if (order.getStatus().next() != target) {
            throw new ConflictException("An order in " + order.getStatus() + " cannot move to " + target);
        }
        order.advanceTo(target);
        return order;
    }
}
