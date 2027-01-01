package com.cs308.store.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;

import jakarta.mail.Message;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;

/** SCRUM-66 and SCRUM-76: the mails about a return; the refund mail carries the return invoice. */
class ReturnEmailServiceTest {

    private ReturnRequestRepository returns;
    private InvoiceRepository invoices;
    private JavaMailSender mailSender;
    private ReturnEmailService service;

    @BeforeEach
    void setUp() {
        returns = mock(ReturnRequestRepository.class);
        invoices = mock(InvoiceRepository.class);
        InvoiceService invoiceService = mock(InvoiceService.class);
        mailSender = mock(JavaMailSender.class);
        service = new ReturnEmailService(returns, invoices, invoiceService, mailSender, "no-reply@store.test");

        given(returns.findRow(3L)).willReturn(Optional.of(new ReturnRow(3L, 42L, "Ada Lovelace", "ada@example.com",
                "Basic Tee", "M / Black", 2, new BigDecimal("160.00"), null, ReturnStatus.APPROVED, Instant.now(),
                Instant.now(), null)));
        Invoice invoice = new Invoice(42L, "RET-2026-000003", new BigDecimal("160.00"));
        ReflectionTestUtils.setField(invoice, "id", 9L);
        given(invoices.findByReturnRequestId(3L)).willReturn(Optional.of(invoice));
        given(invoiceService.pdfForSalesManager(9L))
                .willReturn(new InvoiceService.InvoicePdf("RET-2026-000003.pdf", "%PDF-1.4".getBytes()));
        given(mailSender.createMimeMessage()).willAnswer(call -> new MimeMessage((Session) null));
    }

    private MimeMessage sent() throws Exception {
        ArgumentCaptor<MimeMessage> message = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(message.capture());
        message.getValue().saveChanges();
        return message.getValue();
    }

    /** The whole mail as it goes to the server, with the text and the attachment's headers. */
    private static String raw(MimeMessage message) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        message.writeTo(out);
        return out.toString(StandardCharsets.UTF_8);
    }

    @Test
    void approvalMailSaysHowMuchWillComeBackWithoutAnInvoice() throws Exception {
        assertThat(service.send(3L, ReturnStatus.APPROVED)).isTrue();

        MimeMessage message = sent();
        assertThat(message.getRecipients(Message.RecipientType.TO)[0].toString()).isEqualTo("ada@example.com");
        assertThat(message.getSubject()).isEqualTo("Your return for order #42 was approved");
        assertThat(raw(message)).contains("Hello Ada Lovelace", "Basic Tee (M / Black), quantity 2",
                "You will get 160.00 TL back").doesNotContain("RET-2026-000003.pdf");
        verify(invoices, never()).markEmailed(anyLong(), any());
    }

    @Test
    void refundMailHasTheAmountAndTheReturnInvoice() throws Exception {
        service.send(3L, ReturnStatus.REFUNDED);

        assertThat(raw(sent())).contains("refunded 160.00 TL to your card", "RET-2026-000003.pdf", "application/pdf");
        verify(invoices).markEmailed(eq(9L), any(Instant.class));
    }

    @Test
    void mailServerDownDoesNotThrowAndLeavesTheInvoiceNotEmailed() {
        willThrow(new MailSendException("Connection refused")).given(mailSender).send(any(MimeMessage.class));

        assertThat(service.send(3L, ReturnStatus.REFUNDED)).isFalse();
        verify(invoices, never()).markEmailed(anyLong(), any());
    }

    @Test
    void unknownReturnSendsNothing() {
        assertThat(service.send(99L, ReturnStatus.APPROVED)).isFalse();
        verify(mailSender, never()).send(any(MimeMessage.class));
    }
}
