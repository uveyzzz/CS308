package com.cs308.store.order;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {

    /** The order's sales invoice. Its return invoices are found by their return. */
    @Query("SELECT i FROM Invoice i WHERE i.orderId = :orderId AND i.returnRequestId IS NULL")
    Optional<Invoice> findByOrderId(@Param("orderId") Long orderId);

    /** The invoice of a refund (SCRUM-76). */
    Optional<Invoice> findByReturnRequestId(Long returnRequestId);

    /** The return invoices of several returns in one query, for a page of the order history. */
    List<Invoice> findByReturnRequestIdIn(Collection<Long> returnRequestIds);

    /**
     * Records that the invoice was emailed (SCRUM-38). Only an empty emailed_at is set, so the
     * first send time is kept.
     */
    @Transactional
    @Modifying
    @Query("UPDATE Invoice i SET i.emailedAt = :at WHERE i.id = :id AND i.emailedAt IS NULL")
    int markEmailed(@Param("id") Long id, @Param("at") Instant at);

    /** The sales invoices of several orders in one query, for a page of the order history (SCRUM-39). */
    @Query("SELECT i FROM Invoice i WHERE i.orderId IN :orderIds AND i.returnRequestId IS NULL")
    List<Invoice> findByOrderIdIn(@Param("orderIds") Collection<Long> orderIds);

    /**
     * The sales manager's invoice list (SCRUM-63): invoices issued from {@code from} (inclusive) to
     * {@code to} (exclusive), newest first, with the customer and the order's current status.
     * sales and returns switch each kind of invoice on or off (SCRUM-76).
     * The index on invoices.issued_at (V6) is there for this query.
     */
    @Query(value = """
            SELECT new com.cs308.store.order.SalesInvoiceRow(i.id, i.invoiceNumber, i.issuedAt, o.id,
                   u.fullName, u.email, i.totalAmount, o.status, i.returnRequestId)
            FROM Invoice i
            JOIN CustomerOrder o ON o.id = i.orderId
            JOIN User u ON u.id = o.userId
            WHERE i.issuedAt >= :from AND i.issuedAt < :to
              AND ((:sales = true AND i.returnRequestId IS NULL)
                OR (:returns = true AND i.returnRequestId IS NOT NULL))
            ORDER BY i.issuedAt DESC, i.id DESC
            """,
            countQuery = """
            SELECT count(i) FROM Invoice i
            WHERE i.issuedAt >= :from AND i.issuedAt < :to
              AND ((:sales = true AND i.returnRequestId IS NULL)
                OR (:returns = true AND i.returnRequestId IS NOT NULL))
            """)
    Page<SalesInvoiceRow> findIssuedBetween(@Param("from") Instant from, @Param("to") Instant to,
            @Param("sales") boolean sales, @Param("returns") boolean returns, Pageable pageable);
}