package com.cs308.store.order;

/** A sale (the customer paid) or a return (the store paid back, SCRUM-76). The amount is positive on both. */
public enum InvoiceType {
    SALE,
    RETURN;

    /** An invoice that belongs to a return request is a return invoice. */
    static InvoiceType of(Long returnRequestId) {
        return returnRequestId == null ? SALE : RETURN;
    }
}
