package com.cs308.store.order;

import java.time.Instant;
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
 * Sends the invoice PDF to the customer's email address (requirement 4, SCRUM-38).
 *
 * A failed mail never cancels the order: the order is already saved when this runs. The failure
 * is logged and invoices.emailed_at stays empty, so the invoice can be sent again later.
 */
@Service
public class InvoiceEmailService {

    private static final Logger log = LoggerFactory.getLogger(InvoiceEmailService.class);

    private final InvoiceRepository invoices;
    private final InvoiceService invoiceService;
    private final JavaMailSender mailSender;
    private final String from;

    public InvoiceEmailService(InvoiceRepository invoices, InvoiceService invoiceService, JavaMailSender mailSender,
            @Value("${app.mail.from}") String from) {
        this.invoices = invoices;
        this.invoiceService = invoiceService;
        this.mailSender = mailSender;
        this.from = from;
    }

    /**
     * Emails the invoice of one order, once. Does nothing if the order has no invoice or the
     * invoice was already emailed.
     *
     * @return true if the mail was sent and emailed_at was set
     */
    public boolean send(long userId, long orderId) {
        Optional<Invoice> stored = invoices.findByOrderId(orderId);
        if (stored.isEmpty() || stored.get().isEmailed()) {
            return false;
        }
        Invoice invoice = stored.get();
        try {
            // The PDF and its file name come from SCRUM-36's pdfForCustomer; the customer's name and
            // address for the mail come from the same invoice as JSON.
            InvoiceService.InvoicePdf pdf = invoiceService.pdfForCustomer(userId, orderId);
            InvoiceResponse data = invoiceService.getForCustomer(userId, orderId);
            mailSender.send(message(data, pdf));
        } catch (MailException | MessagingException e) {
            // No card or customer details in the log, only which invoice failed and why.
            log.warn("Invoice {} of order {} could not be emailed; emailed_at stays empty: {}",
                    invoice.getInvoiceNumber(), orderId, e.getMessage());
            return false;
        }
        invoices.markEmailed(invoice.getId(), Instant.now());
        return true;
    }

    /** A short text and the invoice PDF, under the file name pdfForCustomer gives (the invoice number). */
    private MimeMessage message(InvoiceResponse invoice, InvoiceService.InvoicePdf pdf) throws MessagingException {
        MimeMessage message = mailSender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
        helper.setFrom(from);
        helper.setTo(invoice.customerEmail());
        helper.setSubject("Your CS308 Store invoice " + invoice.invoiceNumber());
        helper.setText("""
                Hello %s,

                Thank you for your order #%d. Your invoice %s is attached as a PDF.
                Total: %s

                CS308 Store
                """.formatted(invoice.customerName(), invoice.orderId(), invoice.invoiceNumber(),
                InvoicePdfRenderer.money(invoice.totalAmount())));
        helper.addAttachment(pdf.fileName(), new ByteArrayResource(pdf.content()), "application/pdf");
        return message;
    }
}
