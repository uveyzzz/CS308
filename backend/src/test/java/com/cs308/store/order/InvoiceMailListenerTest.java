package com.cs308.store.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import java.lang.reflect.Method;

import org.junit.jupiter.api.Test;
import org.springframework.scheduling.annotation.Async;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/** SCRUM-38: when the invoice email is sent. */
class InvoiceMailListenerTest {

    @Test
    void emailsTheInvoiceOfTheAnnouncedOrder() {
        InvoiceEmailService emailService = mock(InvoiceEmailService.class);

        new InvoiceMailListener(emailService).onInvoiceIssued(new InvoiceIssuedEvent(7L, 42L));

        verify(emailService).send(7L, 42L);
    }

    /**
     * Only after the commit, so a rolled-back order never sends mail; and off the request thread,
     * so the mail server cannot slow down or fail the order.
     */
    @Test
    void runsAfterTheCommitAndOffTheRequestThread() throws Exception {
        Method handler = InvoiceMailListener.class.getMethod("onInvoiceIssued", InvoiceIssuedEvent.class);

        TransactionalEventListener listener = handler.getAnnotation(TransactionalEventListener.class);
        assertThat(listener).isNotNull();
        assertThat(listener.phase()).isEqualTo(TransactionPhase.AFTER_COMMIT);
        assertThat(listener.fallbackExecution()).isFalse();
        assertThat(handler.getAnnotation(Async.class)).isNotNull();
    }
}
