package com.cs308.store.order;

import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Emails the customer about their return after the change is saved (SCRUM-66), the same way as
 * InvoiceMailListener: a rolled-back refund sends nothing, and a slow mail server holds nobody up.
 */
@Component
public class ReturnMailListener {

    private final ReturnEmailService returnEmailService;

    public ReturnMailListener(ReturnEmailService returnEmailService) {
        this.returnEmailService = returnEmailService;
    }

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onStatusChanged(ReturnStatusChangedEvent event) {
        returnEmailService.send(event.returnId(), event.status());
    }
}
