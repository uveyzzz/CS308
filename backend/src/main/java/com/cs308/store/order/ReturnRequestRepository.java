package com.cs308.store.order;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface ReturnRequestRepository extends JpaRepository<ReturnRequest, Long> {

    /** A return with its order line, order and customer. */
    String ROWS = """
            SELECT new com.cs308.store.order.ReturnRow(r.id, o.id, u.fullName, u.email, oi.productName,
                   oi.variantLabel, r.quantity, r.refundAmount, r.reason, r.status, o.createdAt,
                   r.requestedAt, r.refundedAt)
            FROM ReturnRequest r
            JOIN OrderItem oi ON oi.id = r.orderItemId
            JOIN CustomerOrder o ON o.id = oi.orderId
            JOIN User u ON u.id = o.userId
            """;

    /** The returns of several order lines in one query, for a page of the order history. */
    List<ReturnRequest> findByOrderItemIdInOrderByIdAsc(Collection<Long> orderItemIds);

    /** Locks the row, so two clicks on "refund" cannot both pay (requirement 18). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<ReturnRequest> findWithLockById(Long id);

    /** The sales manager's list. Oldest first, so nobody waits at the bottom. */
    @Query(value = ROWS + " WHERE r.status IN :statuses ORDER BY r.requestedAt ASC, r.id ASC",
            countQuery = "SELECT count(r) FROM ReturnRequest r WHERE r.status IN :statuses")
    Page<ReturnRow> findRows(@Param("statuses") Collection<ReturnStatus> statuses, Pageable pageable);

    @Query(ROWS + " WHERE r.id = :id")
    Optional<ReturnRow> findRow(@Param("id") Long id);
}
