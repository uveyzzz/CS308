package com.cs308.store.wishlist;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

import com.cs308.store.catalog.ProductDiscountedEvent;

/**
 * Tells every customer with a product in their wishlist about its discount (requirement 11,
 * SCRUM-69). Each customer gets their own mail, so nobody sees another customer's address. A mail
 * that fails is only logged, and the others are still sent.
 */
@Service
public class WishlistDiscountEmailService {

    private static final Logger log = LoggerFactory.getLogger(WishlistDiscountEmailService.class);
    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private final WishlistItemRepository wishlistItems;
    private final JavaMailSender mailSender;
    private final String from;
    private final String storeUrl;

    public WishlistDiscountEmailService(WishlistItemRepository wishlistItems, JavaMailSender mailSender,
            @Value("${app.mail.from}") String from, @Value("${app.store-url}") String storeUrl) {
        this.wishlistItems = wishlistItems;
        this.mailSender = mailSender;
        this.from = from;
        this.storeUrl = storeUrl;
    }

    /** @return how many mails were sent */
    public int send(ProductDiscountedEvent discount) {
        int sent = 0;
        for (WishlistCustomer customer : wishlistItems.findCustomers(discount.productId())) {
            try {
                mailSender.send(message(customer, discount));
                sent++;
            } catch (MailException e) {
                // No customer details in the log, only which product and why.
                log.warn("A discount mail for product {} could not be sent: {}", discount.productId(), e.getMessage());
            }
        }
        return sent;
    }

    private SimpleMailMessage message(WishlistCustomer customer, ProductDiscountedEvent discount) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(customer.email());
        message.setSubject("%s from your wishlist is now %s%% off".formatted(discount.productName(),
                discount.newDiscountRate().stripTrailingZeros().toPlainString()));
        message.setText("""
                Hello %s,

                %s is in your wishlist, and its price just dropped.

                Old price: %s
                New price: %s

                See it in the store: %s/product/%s

                CS308 Store
                """.formatted(customer.fullName(), discount.productName(), money(oldPrice(discount)),
                money(discount.finalPrice()), storeUrl, discount.slug()));
        return message;
    }

    /**
     * What customers paid until now. Not always the full price: the product may have had a smaller
     * discount before. Rounded like final_price in the database.
     */
    static BigDecimal oldPrice(ProductDiscountedEvent discount) {
        return discount.price().multiply(HUNDRED.subtract(discount.oldDiscountRate()))
                .divide(HUNDRED, 2, RoundingMode.HALF_UP);
    }

    /** The same format as the prices in the store, e.g. $1,234.50. */
    private static String money(BigDecimal amount) {
        return String.format(Locale.US, "$%,.2f", amount);
    }
}
