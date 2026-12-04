package com.cs308.store.order;

import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Emails the invoice once the order is saved (requirement 4, SCRUM-38).
 *
 * AFTER_COMMIT: a rolled-back order (declined card, no stock) never sends mail.
 * Async: the customer gets the order response without waiting for the mail server, and a slow or
 * broken mail server cannot hold up or fail the order.
 */
@Component
public class InvoiceMailListener {

    private final InvoiceEmailService invoiceEmailService;

    public InvoiceMailListener(InvoiceEmailService invoiceEmailService) {
        this.invoiceEmailService = invoiceEmailService;
    }

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onInvoiceIssued(InvoiceIssuedEvent event) {
        invoiceEmailService.send(event.userId(), event.orderId());
    }
}
