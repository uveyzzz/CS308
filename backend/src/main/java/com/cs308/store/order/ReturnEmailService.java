package com.cs308.store.order;

import java.time.Instant;
import java.util.Locale;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;

/**
 * Tells the customer that their return was approved, rejected or refunded (requirement 16,
 * SCRUM-66). The refund mail carries the return invoice as a PDF, like the mail of a sales invoice
 * (SCRUM-76). A failed mail is only logged: the return itself is already saved.
 */
@Service
public class ReturnEmailService {

    private static final Logger log = LoggerFactory.getLogger(ReturnEmailService.class);

    private final ReturnRequestRepository returns;
    private final InvoiceRepository invoices;
    private final InvoiceService invoiceService;
    private final JavaMailSender mailSender;
    private final String from;

    public ReturnEmailService(ReturnRequestRepository returns, InvoiceRepository invoices,
            InvoiceService invoiceService, JavaMailSender mailSender,
            @Value("${app.mail.from}") String from) {
        this.returns = returns;
        this.invoices = invoices;
        this.invoiceService = invoiceService;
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
            Optional<Invoice> invoice = status == ReturnStatus.REFUNDED ? invoices.findByReturnRequestId(returnId)
                    : Optional.empty();
            mailSender.send(message(row.get(), status, invoice));
            invoice.ifPresent(i -> invoices.markEmailed(i.getId(), Instant.now()));
            return true;
        } catch (MailException | MessagingException e) {
            log.warn("The {} mail of return {} could not be sent: {}", status, returnId, e.getMessage());
            return false;
        }
    }

    private MimeMessage message(ReturnRow row, ReturnStatus status, Optional<Invoice> invoice)
            throws MessagingException {
        String amount = InvoicePdfRenderer.money(row.refundAmount());
        String result = switch (status) {
            case APPROVED -> "Your return was approved. Please send the product back to the store.\n"
                    + "You will get " + amount + " back when we receive it.";
            case REJECTED -> "Sorry, your return was not approved.";
            case REFUNDED -> "We received the product and refunded " + amount + " to your card."
                    + (invoice.isPresent() ? "\nYour return invoice is attached as a PDF." : "");
            case REQUESTED -> throw new IllegalArgumentException("No mail for a new request");
        };
        MimeMessage message = mailSender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
        helper.setFrom(from);
        helper.setTo(row.customerEmail());
        helper.setSubject("Your return for order #" + row.orderId() + " was " + status.name().toLowerCase(Locale.ROOT));
        helper.setText("""
                Hello %s,

                Product: %s (%s), quantity %d

                %s

                CS308 Store
                """.formatted(row.customerName(), row.productName(), row.variantLabel(), row.quantity(), result));
        if (invoice.isPresent()) {
            InvoiceService.InvoicePdf pdf = invoiceService.pdfForSalesManager(invoice.get().getId());
            helper.addAttachment(pdf.fileName(), new ByteArrayResource(pdf.content()), "application/pdf");
        }
        return message;
    }
}
