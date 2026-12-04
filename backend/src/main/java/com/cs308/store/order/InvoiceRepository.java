package com.cs308.store.order;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {

    Optional<Invoice> findByOrderId(Long orderId);

    /** The invoices of several orders in one query, for a page of the order history (SCRUM-39). */
    List<Invoice> findByOrderIdIn(Collection<Long> orderIds);
}
