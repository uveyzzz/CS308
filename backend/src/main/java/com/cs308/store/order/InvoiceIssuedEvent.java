package com.cs308.store.order;

/**
 * Published by OrderService when an order and its invoice are saved (SCRUM-38). Listeners that use
 * TransactionPhase.AFTER_COMMIT only see it once the order is really in the database.
 */
public record InvoiceIssuedEvent(long userId, long orderId) {
}
