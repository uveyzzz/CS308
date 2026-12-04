package com.cs308.store.order;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {

    Optional<Invoice> findByOrderId(Long orderId);

    /**
     * Records that the invoice was emailed (SCRUM-38). Only an empty emailed_at is set, so the
     * first send time is kept.
     */
    @Transactional
    @Modifying
    @Query("UPDATE Invoice i SET i.emailedAt = :at WHERE i.id = :id AND i.emailedAt IS NULL")
    int markEmailed(@Param("id") Long id, @Param("at") Instant at);

    /** The invoices of several orders in one query, for a page of the order history (SCRUM-39). */
    List<Invoice> findByOrderIdIn(Collection<Long> orderIds);
}