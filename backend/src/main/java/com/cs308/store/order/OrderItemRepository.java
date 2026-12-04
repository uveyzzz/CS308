package com.cs308.store.order;

import java.util.Collection;
import java.util.List;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrderItemRepository extends JpaRepository<OrderItem, Long> {

    List<OrderItem> findByOrderId(Long orderId);

    /** The lines of several orders in one query, for a page of the order history (SCRUM-39). */
    List<OrderItem> findByOrderIdInOrderByIdAsc(Collection<Long> orderIds);

    /**
     * The product manager's delivery list (requirement 12, SCRUM-40): one row per order line with
     * the same columns as the delivery_list view in V6, plus the order's status and date.
     * Written in JPQL over the entities instead of reading the view, so Hibernate maps every column
     * to its Java type. Oldest orders first, so nothing waits at the bottom of the list.
     */
    @Query(value = """
            SELECT new com.cs308.store.order.DeliveryRow(oi.id, o.id, o.userId, v.productId, oi.productName,
                   oi.variantLabel, oi.quantity, oi.unitPrice * oi.quantity, o.shippingAddress, o.status, o.createdAt)
            FROM OrderItem oi
            JOIN CustomerOrder o ON o.id = oi.orderId
            JOIN ProductVariant v ON v.id = oi.variantId
            WHERE o.status IN :statuses
            ORDER BY o.createdAt ASC, oi.id ASC
            """,
            countQuery = """
            SELECT count(oi) FROM OrderItem oi
            JOIN CustomerOrder o ON o.id = oi.orderId
            WHERE o.status IN :statuses
            """)
    Page<DeliveryRow> findDeliveries(@Param("statuses") Collection<OrderStatus> statuses, Pageable pageable);

    /** The lines in the order they were saved, for the invoice. */
    List<OrderItem> findByOrderIdOrderByIdAsc(Long orderId);
}
