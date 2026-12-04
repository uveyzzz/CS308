package com.cs308.store.order;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import jakarta.persistence.LockModeType;

public interface OrderRepository extends JpaRepository<Order, Long> {

    /** A customer's order history, newest first (requirement 3). */
    List<Order> findByUserIdOrderByCreatedAtDesc(Long userId);

    /**
     * Locks the order row until the transaction ends (SELECT ... FOR UPDATE), so two product
     * managers cannot change the same order's status at the same time (requirement 18).
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Order> findWithLockById(Long id);
}
