package com.cs308.store.wishlist;

import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.cs308.store.catalog.ProductDiscountedEvent;

/**
 * Emails the customers who saved a product when it gets a new or bigger discount (requirement 11,
 * SCRUM-69), the same way as InvoiceMailListener: only after the discount is saved, and in the
 * background, so the sales manager does not wait for the mail server.
 */
@Component
public class WishlistDiscountMailListener {

    private final WishlistDiscountEmailService emailService;

    public WishlistDiscountMailListener(WishlistDiscountEmailService emailService) {
        this.emailService = emailService;
    }

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onProductDiscounted(ProductDiscountedEvent event) {
        emailService.send(event);
    }
}
