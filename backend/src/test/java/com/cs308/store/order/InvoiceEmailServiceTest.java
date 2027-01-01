package com.cs308.store.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;

import jakarta.mail.BodyPart;
import jakarta.mail.Message;
import jakarta.mail.MessagingException;
import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;

/** SCRUM-38: the invoice email, with a mocked mail sender. */
class InvoiceEmailServiceTest {

    private static final long CUSTOMER = 7L;
    private static final long ORDER = 42L;
    private static final byte[] PDF = "%PDF-1.4 test".getBytes();

    private InvoiceRepository invoices;
    private InvoiceService invoiceService;
    private JavaMailSender mailSender;
    private InvoiceEmailService service;
    private Invoice invoice;

    @BeforeEach
    void setUp() {
        invoices = mock(InvoiceRepository.class);
        invoiceService = mock(InvoiceService.class);
        mailSender = mock(JavaMailSender.class);
        service = new InvoiceEmailService(invoices, invoiceService, mailSender,
                "CS308 Store <no-reply@store.test>");

        invoice = new Invoice(ORDER, "INV-2026-000042", new BigDecimal("279.80"));
        ReflectionTestUtils.setField(invoice, "id", 5L);
        InvoiceResponse data = new InvoiceResponse(5L, "INV-2026-000042", Instant.now(), ORDER, "Ada Lovelace",
                "ada@example.com", null, "Tuzla, Istanbul", "Tuzla, Istanbul", "1111",
                List.of(new InvoiceResponse.Line("Basic Tee", "M / Black", 2, new BigDecimal("79.90"),
                        new BigDecimal("159.80"))),
                new BigDecimal("279.80"), InvoiceType.SALE);

        given(invoices.findByOrderId(ORDER)).willReturn(Optional.of(invoice));
        given(invoiceService.getForCustomer(CUSTOMER, ORDER)).willReturn(data);
        // The PDF and its file name come from pdfForCustomer (SCRUM-36), as the SCRUM-36 note asks.
        given(invoiceService.pdfForCustomer(CUSTOMER, ORDER))
                .willReturn(new InvoiceService.InvoicePdf("INV-2026-000042.pdf", PDF));
        given(mailSender.createMimeMessage()).willAnswer(invocation -> new MimeMessage((Session) null));
    }

    /** The one message handed to the mail sender, with its headers worked out as sending would. */
    private MimeMessage sentMessage() throws MessagingException {
        ArgumentCaptor<MimeMessage> sent = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender, times(1)).send(sent.capture());
        MimeMessage message = sent.getValue();
        message.saveChanges();
        return message;
    }

    /** Every leaf part of the message: the text body and the attachment. */
    private static List<Part> leaves(Part part) throws MessagingException, IOException {
        List<Part> found = new ArrayList<>();
        if (part.getContent() instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                BodyPart child = multipart.getBodyPart(i);
                found.addAll(leaves(child));
            }
        } else {
            found.add(part);
        }
        return found;
    }

    @Test
    void sendsOneMailWithTheInvoicePdfAttached() throws Exception {
        assertThat(service.send(CUSTOMER, ORDER)).isTrue();

        MimeMessage message = sentMessage();
        assertThat(message.getRecipients(Message.RecipientType.TO)).extracting(Object::toString)
                .containsExactly("ada@example.com");
        assertThat(message.getFrom()[0].toString()).contains("no-reply@store.test");
        assertThat(message.getSubject()).isEqualTo("Your CS308 Store invoice INV-2026-000042");

        List<Part> parts = leaves(message);
        Part attachment = parts.stream().filter(p -> isAttachment(p)).findFirst().orElseThrow();
        assertThat(attachment.getFileName()).isEqualTo("INV-2026-000042.pdf");
        assertThat(attachment.getContentType()).startsWith("application/pdf");
        assertThat(attachment.getInputStream().readAllBytes()).isEqualTo(PDF);

        Part text = parts.stream().filter(p -> !isAttachment(p)).findFirst().orElseThrow();
        assertThat((String) text.getContent())
                .contains("Hello Ada Lovelace")
                .contains("order #42")
                .contains("279.80 TL");
    }

    @Test
    void aSentMailFillsEmailedAt() {
        service.send(CUSTOMER, ORDER);

        verify(invoices).markEmailed(eq(5L), any(Instant.class));
    }

    @Test
    void mailServerDownDoesNotThrowAndLeavesEmailedAtEmpty() {
        willThrow(new MailSendException("Connection refused")).given(mailSender).send(any(MimeMessage.class));

        assertThatCode(() -> assertThat(service.send(CUSTOMER, ORDER)).isFalse()).doesNotThrowAnyException();

        verify(invoices, never()).markEmailed(anyLong(), any());
    }

    @Test
    void anInvoiceIsEmailedOnlyOnce() {
        invoice.markEmailed();

        assertThat(service.send(CUSTOMER, ORDER)).isFalse();

        verify(mailSender, never()).send(any(MimeMessage.class));
    }

    @Test
    void orderWithoutAnInvoiceSendsNothing() {
        given(invoices.findByOrderId(ORDER)).willReturn(Optional.empty());

        assertThat(service.send(CUSTOMER, ORDER)).isFalse();

        verify(mailSender, never()).send(any(MimeMessage.class));
    }

    private static boolean isAttachment(Part part) {
        try {
            return Part.ATTACHMENT.equalsIgnoreCase(part.getDisposition());
        } catch (MessagingException e) {
            throw new IllegalStateException(e);
        }
    }
}
