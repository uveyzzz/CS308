package com.cs308.store.order;

/** Where an order is in delivery (requirement 3). Stored as text in orders.status (V6). */
public enum OrderStatus {
    PROCESSING,
    IN_TRANSIT,
    DELIVERED,
    CANCELLED;

    /**
     * The only status an order can move to from this one (SCRUM-40), or null when it cannot move
     * on: a delivered or cancelled order stays where it is, and no step can be skipped or undone.
     */
    public OrderStatus next() {
        return switch (this) {
            case PROCESSING -> IN_TRANSIT;
            case IN_TRANSIT -> DELIVERED;
            case DELIVERED, CANCELLED -> null;
        };
    }
}
