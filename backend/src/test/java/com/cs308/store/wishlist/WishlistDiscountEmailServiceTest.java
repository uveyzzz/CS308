package com.cs308.store.wishlist;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

import com.cs308.store.catalog.ProductDiscountedEvent;

/** SCRUM-69: customers hear about a discount on a product in their wishlist (requirement 11). */
class WishlistDiscountEmailServiceTest {

    private static final WishlistCustomer ADA = new WishlistCustomer("Ada Lovelace", "ada@example.com");
    private static final WishlistCustomer GRACE = new WishlistCustomer("Grace Hopper", "grace@example.com");

    private final WishlistItemRepository wishlistItems = mock(WishlistItemRepository.class);
    private final JavaMailSender mailSender = mock(JavaMailSender.class);
    private final WishlistDiscountEmailService service = new WishlistDiscountEmailService(wishlistItems, mailSender,
            "no-reply@store.test", "https://store.test");

    private static ProductDiscountedEvent discount(String oldRate, String newRate, String price, String finalPrice) {
        return new ProductDiscountedEvent(5L, "Leather Belt", "leather-belt", new BigDecimal(oldRate),
                new BigDecimal(newRate), new BigDecimal(price), new BigDecimal(finalPrice));
    }

    private List<SimpleMailMessage> sent(int count) {
        ArgumentCaptor<SimpleMailMessage> messages = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender, times(count)).send(messages.capture());
        return messages.getAllValues();
    }

    @Test
    void showsTheProductBothPricesAndTheLink() {
        given(wishlistItems.findCustomers(5L)).willReturn(List.of(ADA));

        assertThat(service.send(discount("0.00", "20.00", "1244.90", "995.92"))).isEqualTo(1);

        SimpleMailMessage message = sent(1).get(0);
        assertThat(message.getFrom()).isEqualTo("no-reply@store.test");
        assertThat(message.getSubject()).isEqualTo("Leather Belt from your wishlist is now 20% off");
        assertThat(message.getText()).contains("Hello Ada Lovelace", "Old price: $1,244.90", "New price: $995.92",
                "https://store.test/product/leather-belt");
    }

    /** One mail each: with one shared mail every customer would see the others' addresses. */
    @Test
    void sendsEachCustomerTheirOwnMail() {
        given(wishlistItems.findCustomers(5L)).willReturn(List.of(ADA, GRACE));

        assertThat(service.send(discount("0", "20", "44.90", "35.92"))).isEqualTo(2);

        List<SimpleMailMessage> messages = sent(2);
        assertThat(messages.get(0).getTo()).containsExactly("ada@example.com");
        assertThat(messages.get(1).getTo()).containsExactly("grace@example.com");
        assertThat(messages).allSatisfy(m -> {
            assertThat(m.getCc()).isNull();
            assertThat(m.getBcc()).isNull();
        });
    }

    @Test
    void sendsNothingWhenNobodySavedTheProduct() {
        given(wishlistItems.findCustomers(5L)).willReturn(List.of());

        assertThat(service.send(discount("0", "20", "44.90", "35.92"))).isZero();

        verify(mailSender, never()).send(any(SimpleMailMessage.class));
    }

    @Test
    void aFailedMailDoesNotStopTheOthers() {
        given(wishlistItems.findCustomers(5L)).willReturn(List.of(ADA, GRACE));
        willThrow(new MailSendException("Mailbox unavailable")).willDoNothing()
                .given(mailSender).send(any(SimpleMailMessage.class));

        assertThat(service.send(discount("0", "20", "44.90", "35.92"))).isEqualTo(1);

        sent(2);
    }

    /** A product that was already discounted shows the price customers saw until now. */
    @ParameterizedTest
    @CsvSource({ "0, 44.90, 44.90", "10, 44.90, 40.41", "33.33, 19.99, 13.33", "15, 0.10, 0.09" })
    void theOldPriceIncludesTheOldDiscount(String oldRate, String price, String expected) {
        assertThat(WishlistDiscountEmailService.oldPrice(discount(oldRate, "50", price, "1.00")))
                .isEqualByComparingTo(expected);
    }

    @Test
    void aRateWithDecimalsIsShownAsItIs() {
        given(wishlistItems.findCustomers(5L)).willReturn(List.of(ADA));

        service.send(discount("0", "12.50", "44.90", "39.29"));

        assertThat(sent(1).get(0).getSubject()).endsWith("now 12.5% off");
    }
}
