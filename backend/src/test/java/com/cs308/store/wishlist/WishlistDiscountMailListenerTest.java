package com.cs308.store.wishlist;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import java.lang.reflect.Method;
import java.math.BigDecimal;

import org.junit.jupiter.api.Test;
import org.springframework.scheduling.annotation.Async;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.cs308.store.catalog.ProductDiscountedEvent;

/** SCRUM-69: when the discount email is sent. */
class WishlistDiscountMailListenerTest {

    @Test
    void emailsAboutTheAnnouncedDiscount() {
        WishlistDiscountEmailService emailService = mock(WishlistDiscountEmailService.class);
        ProductDiscountedEvent event = new ProductDiscountedEvent(5L, "Leather Belt", "leather-belt", BigDecimal.ZERO,
                new BigDecimal("20.00"), new BigDecimal("44.90"), new BigDecimal("35.92"));

        new WishlistDiscountMailListener(emailService).onProductDiscounted(event);

        verify(emailService).send(event);
    }

    /** Only after the commit, so a discount that was not saved is never announced; and in the background. */
    @Test
    void runsAfterTheCommitAndOffTheRequestThread() throws Exception {
        Method handler = WishlistDiscountMailListener.class.getMethod("onProductDiscounted",
                ProductDiscountedEvent.class);

        TransactionalEventListener listener = handler.getAnnotation(TransactionalEventListener.class);
        assertThat(listener).isNotNull();
        assertThat(listener.phase()).isEqualTo(TransactionPhase.AFTER_COMMIT);
        assertThat(listener.fallbackExecution()).isFalse();
        assertThat(handler.getAnnotation(Async.class)).isNotNull();
    }
}
