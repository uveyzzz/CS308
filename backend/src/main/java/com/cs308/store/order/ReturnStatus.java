package com.cs308.store.order;

/** Where a return is (requirement 16, SCRUM-66). Stored as text in return_requests.status (V13). */
public enum ReturnStatus {
    /** The customer asked; the sales manager has not decided yet. */
    REQUESTED,
    /** Accepted. The store waits for the product to come back; no money has moved yet. */
    APPROVED,
    REJECTED,
    /** The product is back in the store, the stock is increased and the money is returned. */
    REFUNDED;

    /** The steps a sales manager can take. A refund always needs an approval first. */
    public boolean canBecome(ReturnStatus target) {
        return switch (this) {
            case REQUESTED -> target == APPROVED || target == REJECTED;
            case APPROVED -> target == REFUNDED;
            case REJECTED, REFUNDED -> false;
        };
    }

    /** True while the sales manager still has something to do. */
    public boolean isOpen() {
        return this == REQUESTED || this == APPROVED;
    }
}
