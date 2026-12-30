package com.cs308.store.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

/** SCRUM-66: the customer hears about the approval and the refunded amount (requirement 16). */
class ReturnEmailServiceTest {

    private ReturnRequestRepository returns;
    private JavaMailSender mailSender;
    private ReturnEmailService service;

    @BeforeEach
    void setUp() {
        returns = mock(ReturnRequestRepository.class);
        mailSender = mock(JavaMailSender.class);
        service = new ReturnEmailService(returns, mailSender, "no-reply@store.test");
        given(returns.findRow(3L)).willReturn(Optional.of(new ReturnRow(3L, 42L, "Ada Lovelace", "ada@example.com",
                "Basic Tee", "M / Black", 2, new BigDecimal("160.00"), null, ReturnStatus.APPROVED, Instant.now(),
                Instant.now(), null)));
    }

    private SimpleMailMessage sent() {
        ArgumentCaptor<SimpleMailMessage> message = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(message.capture());
        return message.getValue();
    }

    @Test
    void approvalMailSaysHowMuchWillComeBack() {
        assertThat(service.send(3L, ReturnStatus.APPROVED)).isTrue();

        SimpleMailMessage message = sent();
        assertThat(message.getTo()).containsExactly("ada@example.com");
        assertThat(message.getSubject()).isEqualTo("Your return for order #42 was approved");
        assertThat(message.getText()).contains("Hello Ada Lovelace", "Basic Tee (M / Black), quantity 2",
                "You will get 160.00 TL back");
    }

    @Test
    void refundMailSaysTheRefundedAmount() {
        service.send(3L, ReturnStatus.REFUNDED);

        assertThat(sent().getText()).contains("refunded 160.00 TL to your card");
    }

    @Test
    void mailServerDownDoesNotThrow() {
        willThrow(new MailSendException("Connection refused")).given(mailSender).send(any(SimpleMailMessage.class));

        assertThat(service.send(3L, ReturnStatus.REFUNDED)).isFalse();
    }

    @Test
    void unknownReturnSendsNothing() {
        assertThat(service.send(99L, ReturnStatus.APPROVED)).isFalse();
        verify(mailSender, never()).send(any(SimpleMailMessage.class));
    }
}
