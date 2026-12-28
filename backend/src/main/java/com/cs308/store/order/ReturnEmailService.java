package com.cs308.store.order;

import java.util.Locale;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

/**
 * Tells the customer that their return was approved, rejected or refunded (requirement 16,
 * SCRUM-66). A failed mail is only logged: the return itself is already saved.
 */
@Service
public class ReturnEmailService {

    private static final Logger log = LoggerFactory.getLogger(ReturnEmailService.class);

    private final ReturnRequestRepository returns;
    private final JavaMailSender mailSender;
    private final String from;

    public ReturnEmailService(ReturnRequestRepository returns, JavaMailSender mailSender,
            @Value("${app.mail.from}") String from) {
        this.returns = returns;
        this.mailSender = mailSender;
        this.from = from;
    }

    /** @return true if a mail was sent */
    public boolean send(long returnId, ReturnStatus status) {
        Optional<ReturnRow> row = returns.findRow(returnId);
        if (row.isEmpty() || status == ReturnStatus.REQUESTED) {
            return false;
        }
        try {
            mailSender.send(message(row.get(), status));
            return true;
        } catch (MailException e) {
            log.warn("The {} mail of return {} could not be sent: {}", status, returnId, e.getMessage());
            return false;
        }
    }

    private SimpleMailMessage message(ReturnRow row, ReturnStatus status) {
        String amount = InvoicePdfRenderer.money(row.refundAmount());
        String result = switch (status) {
            case APPROVED -> "Your return was approved. Please send the product back to the store.\n"
                    + "You will get " + amount + " back when we receive it.";
            case REJECTED -> "Sorry, your return was not approved.";
            case REFUNDED -> "We received the product and refunded " + amount + " to your card.";
            case REQUESTED -> throw new IllegalArgumentException("No mail for a new request");
        };
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(row.customerEmail());
        message.setSubject("Your return for order #" + row.orderId() + " was " + status.name().toLowerCase(Locale.ROOT));
        message.setText("""
                Hello %s,

                Product: %s (%s), quantity %d

                %s

                CS308 Store
                """.formatted(row.customerName(), row.productName(), row.variantLabel(), row.quantity(), result));
        return message;
    }
}
