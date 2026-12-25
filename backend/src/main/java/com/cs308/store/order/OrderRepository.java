package com.cs308.store.order;

import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import jakarta.persistence.LockModeType;

public interface OrderRepository extends JpaRepository<Order, Long> {

    /** One page of a customer's order history (requirement 3, SCRUM-39), sorted by the Pageable. */
    Page<Order> findByUserId(Long userId, Pageable pageable);

    /**
     * Locks the order row until the transaction ends (SELECT ... FOR UPDATE), so two product
     * managers cannot change the same order's status at the same time (requirement 18).
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Order> findWithLockById(Long id);

    /**
     * The same lock, but only for the customer's own order (SCRUM-61). Someone else's order is
     * simply not found, and its row is not locked.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Order> findWithLockByIdAndUserId(Long id, Long userId);
}
