package com.cs308.store.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import com.cs308.store.common.ConflictException;
import com.cs308.store.common.FieldValidationException;
import com.cs308.store.common.ForbiddenException;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.user.Role;
import com.cs308.store.user.User;
import com.cs308.store.user.UserRepository;

/** SCRUM-72: who may start, read, write, claim and close a chat, and what the subscribers are told. */
class ChatServiceTest {

    private static final long CUSTOMER = 10L;
    private static final long AGENT = 20L;
    private static final long OTHER_AGENT = 21L;
    private static final ChatCaller CUSTOMER_CALLER = ChatCaller.user(CUSTOMER, Role.CUSTOMER);
    private static final ChatCaller AGENT_CALLER = ChatCaller.user(AGENT, Role.SUPPORT_AGENT);
    private static final ChatCaller OTHER_AGENT_CALLER = ChatCaller.user(OTHER_AGENT, Role.SUPPORT_AGENT);

    private ChatConversationRepository conversations;
    private ChatMessageRepository messages;
    private ChatAttachmentRepository attachments;
    private UserRepository users;
    private ApplicationEventPublisher events;
    private ChatService service;
    private final List<ChatMessage> saved = new ArrayList<>();
    private final AtomicLong ids = new AtomicLong(100);

    @BeforeEach
    void setUp() {
        conversations = mock(ChatConversationRepository.class);
        messages = mock(ChatMessageRepository.class);
        attachments = mock(ChatAttachmentRepository.class);
        users = mock(UserRepository.class);
        events = mock(ApplicationEventPublisher.class);
        service = new ChatService(conversations, messages, attachments, users, events);

        given(conversations.save(any())).willAnswer(call -> {
            ChatConversation conversation = call.getArgument(0);
            ReflectionTestUtils.setField(conversation, "id", 5L);
            given(conversations.findById(5L)).willReturn(Optional.of(conversation));
            return conversation;
        });
        given(messages.save(any())).willAnswer(call -> {
            ChatMessage message = call.getArgument(0);
            ReflectionTestUtils.setField(message, "id", ids.incrementAndGet());
            saved.add(message);
            return message;
        });
        given(messages.findByConversationIdOrderByIdAsc(anyLong())).willAnswer(call -> List.copyOf(saved));
        given(users.findAllById(any())).willReturn(List.of(user(CUSTOMER, "Ayse Yilmaz"), user(AGENT, "Mert Kaya")));
        given(users.findById(AGENT)).willReturn(Optional.of(user(AGENT, "Mert Kaya")));
    }

    private static User user(long id, String name) {
        User user = new User(name, name.toLowerCase().replace(' ', '.') + "@test.com", "hash", Role.CUSTOMER, "");
        ReflectionTestUtils.setField(user, "id", id);
        return user;
    }

    /** A saved chat with id 5. */
    private ChatConversation existing(ChatConversation conversation, ConversationStatus status, Long agentId) {
        ReflectionTestUtils.setField(conversation, "id", 5L);
        ReflectionTestUtils.setField(conversation, "status", status);
        ReflectionTestUtils.setField(conversation, "agentId", agentId);
        given(conversations.findById(5L)).willReturn(Optional.of(conversation));
        return conversation;
    }

    private ChatConversation customerChat(ConversationStatus status, Long agentId) {
        return existing(ChatConversation.forCustomer(CUSTOMER, Instant.now()), status, agentId);
    }

    @Test
    void aGuestStartsAChatAndGetsATokenThatOnlyTheHashOfIsStored() {
        StartChatResponse started = service.start(ChatCaller.guest(null), "  Zeynep ", "Do you ship to Izmir?");

        assertThat(started.guestToken()).hasSize(43);
        assertThat(started.conversation().status()).isEqualTo(ConversationStatus.WAITING);
        assertThat(started.conversation().guest()).isTrue();
        assertThat(started.conversation().customerName()).isEqualTo("Zeynep");
        assertThat(started.messages()).extracting(MessageView::text).containsExactly("Do you ship to Izmir?");
        ArgumentCaptor<ChatConversation> stored = ArgumentCaptor.forClass(ChatConversation.class);
        verify(conversations).save(stored.capture());
        assertThat(stored.getValue().getGuestTokenHash()).isEqualTo(GuestTokens.hash(started.guestToken()))
                .isNotEqualTo(started.guestToken());
    }

    @Test
    void aGuestNeedsAName() {
        assertThatThrownBy(() -> service.start(ChatCaller.guest(null), " ", "Hello"))
                .isInstanceOf(FieldValidationException.class)
                .extracting("field").isEqualTo("name");
        verify(conversations, never()).save(any());
    }

    @Test
    void aCustomerStartsAChatWithoutAToken() {
        given(conversations.findFirstByCustomerIdAndStatusNot(CUSTOMER, ConversationStatus.CLOSED))
                .willReturn(Optional.empty());

        StartChatResponse started = service.start(CUSTOMER_CALLER, null, "Where is my order?");

        assertThat(started.guestToken()).isNull();
        assertThat(started.conversation().customerName()).isEqualTo("Ayse Yilmaz");
        assertThat(started.conversation().guest()).isFalse();
        verify(events).publishEvent(new ChatEvent.QueueChanged(5L));
    }

    @Test
    void startingAgainAddsToTheCustomersOpenChat() {
        ChatConversation open = customerChat(ConversationStatus.ACTIVE, AGENT);
        given(conversations.findFirstByCustomerIdAndStatusNot(CUSTOMER, ConversationStatus.CLOSED))
                .willReturn(Optional.of(open));

        StartChatResponse started = service.start(CUSTOMER_CALLER, null, "Hello again");

        assertThat(started.conversation().id()).isEqualTo(5L);
        assertThat(saved).extracting(ChatMessage::getBody).containsExactly("Hello again");
        verify(conversations, never()).save(any());
    }

    @Test
    void staffOtherThanCustomersCannotStartAChat() {
        assertThatThrownBy(() -> service.start(ChatCaller.user(3L, Role.SALES_MANAGER), null, "Hi"))
                .isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> service.start(AGENT_CALLER, null, "Hi")).isInstanceOf(ForbiddenException.class);
    }

    @Test
    void onlyTheRightTokenOpensAGuestsChat() {
        String token = GuestTokens.newToken();
        existing(ChatConversation.forGuest("Zeynep", GuestTokens.hash(token), Instant.now()),
                ConversationStatus.WAITING, null);

        assertThat(service.get(ChatCaller.guest(token), 5L).conversation().customerName()).isEqualTo("Zeynep");
        assertThatThrownBy(() -> service.get(ChatCaller.guest(GuestTokens.newToken()), 5L))
                .isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> service.get(ChatCaller.guest(null), 5L)).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> service.get(CUSTOMER_CALLER, 5L)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void aCustomerCannotReadSomeoneElsesChat() {
        customerChat(ConversationStatus.WAITING, null);

        assertThat(service.canWatch(CUSTOMER_CALLER, 5L)).isTrue();
        assertThat(service.canWatch(ChatCaller.user(99L, Role.CUSTOMER), 5L)).isFalse();
        assertThatThrownBy(() -> service.get(ChatCaller.user(99L, Role.CUSTOMER), 5L))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    void anyAgentReadsAWaitingChatButOnlyTheClaimingAgentAnActiveOne() {
        customerChat(ConversationStatus.WAITING, null);
        assertThat(service.canWatch(OTHER_AGENT_CALLER, 5L)).isTrue();

        customerChat(ConversationStatus.ACTIVE, AGENT);
        assertThat(service.canWatch(AGENT_CALLER, 5L)).isTrue();
        assertThat(service.canWatch(OTHER_AGENT_CALLER, 5L)).isFalse();
        assertThat(service.canWatch(ChatCaller.user(3L, Role.PRODUCT_MANAGER), 5L)).isFalse();
    }

    @Test
    void anAgentMustClaimAChatBeforeAnswering() {
        customerChat(ConversationStatus.WAITING, null);

        assertThatThrownBy(() -> service.send(AGENT_CALLER, 5L, "Hi"))
                .isInstanceOf(ConflictException.class).hasMessage("Claim this chat before you answer");
        assertThat(saved).isEmpty();
    }

    @Test
    void theClaimingAgentAnswersAsAgent() {
        customerChat(ConversationStatus.ACTIVE, AGENT);

        MessageView sent = service.send(AGENT_CALLER, 5L, " Your order is on its way. ");

        assertThat(sent.sender()).isEqualTo(MessageSender.AGENT);
        assertThat(sent.senderName()).isEqualTo("Mert Kaya");
        assertThat(sent.text()).isEqualTo("Your order is on its way.");
        verify(events).publishEvent(new ChatEvent.MessagePosted(5L, sent));
    }

    @Test
    void nobodyWritesInAClosedChat() {
        customerChat(ConversationStatus.CLOSED, AGENT);

        assertThatThrownBy(() -> service.send(CUSTOMER_CALLER, 5L, "Hello?"))
                .isInstanceOf(ConflictException.class).hasMessage("This chat is closed");
    }

    @Test
    void claimingGivesTheChatToTheAgentAndTellsEveryone() {
        ChatConversation conversation = customerChat(ConversationStatus.WAITING, null);
        given(conversations.claim(eq(5L), eq(AGENT), any(), eq(ConversationStatus.ACTIVE),
                eq(ConversationStatus.WAITING))).willAnswer(call -> {
                    ReflectionTestUtils.setField(conversation, "status", ConversationStatus.ACTIVE);
                    ReflectionTestUtils.setField(conversation, "agentId", AGENT);
                    return 1;
                });

        ConversationView claimed = service.claim(AGENT, 5L);

        assertThat(claimed.status()).isEqualTo(ConversationStatus.ACTIVE);
        assertThat(claimed.agentName()).isEqualTo("Mert Kaya");
        assertThat(saved).extracting(ChatMessage::getBody).containsExactly("Mert from support joined the chat.");
        verify(events).publishEvent(new ChatEvent.Claimed(5L, claimed));
        verify(events).publishEvent(new ChatEvent.QueueChanged(5L));
    }

    @Test
    void theSecondAgentToClaimGetsAConflict() {
        customerChat(ConversationStatus.ACTIVE, OTHER_AGENT);
        given(conversations.claim(anyLong(), anyLong(), any(), any(), any())).willReturn(0);

        assertThatThrownBy(() -> service.claim(AGENT, 5L))
                .isInstanceOf(ConflictException.class).hasMessage("Another agent already took this chat");
        assertThat(saved).isEmpty();
    }

    @Test
    void claimingAClosedOrMissingChatFails() {
        customerChat(ConversationStatus.CLOSED, null);
        given(conversations.claim(anyLong(), anyLong(), any(), any(), any())).willReturn(0);
        assertThatThrownBy(() -> service.claim(AGENT, 5L)).hasMessage("This chat is closed");

        given(conversations.findById(6L)).willReturn(Optional.empty());
        assertThatThrownBy(() -> service.claim(AGENT, 6L)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void closingAWaitingChatTakesItOutOfTheQueue() {
        customerChat(ConversationStatus.WAITING, null);

        ConversationView closed = service.close(CUSTOMER_CALLER, 5L);

        assertThat(closed.status()).isEqualTo(ConversationStatus.CLOSED);
        assertThat(closed.closedAt()).isNotNull();
        assertThat(saved).extracting(ChatMessage::getSender).containsExactly(MessageSender.SYSTEM);
        verify(events).publishEvent(new ChatEvent.Closed(5L, closed));
        verify(events).publishEvent(new ChatEvent.QueueChanged(5L));
    }

    @Test
    void anAgentClosesOnlyAChatTheyClaimed() {
        customerChat(ConversationStatus.WAITING, null);

        assertThatThrownBy(() -> service.close(AGENT_CALLER, 5L)).isInstanceOf(ConflictException.class);
    }

    @Test
    void theQueueShowsEachChatWithItsNewestMessage() {
        ChatConversation first = ChatConversation.forCustomer(CUSTOMER, Instant.now());
        ReflectionTestUtils.setField(first, "id", 5L);
        ChatMessage last = new ChatMessage(5L, MessageSender.CUSTOMER, CUSTOMER, "Hello?", Instant.now());
        given(conversations.findByStatusOrderByCreatedAtAscIdAsc(ConversationStatus.WAITING)).willReturn(List.of(first));
        given(messages.findLatestOf(List.of(5L))).willReturn(List.of(last));

        List<QueueItem> queue = service.queue();

        assertThat(queue).hasSize(1);
        assertThat(queue.get(0).conversation().customerName()).isEqualTo("Ayse Yilmaz");
        assertThat(queue.get(0).lastMessage().text()).isEqualTo("Hello?");
    }

    @Test
    void onlyCustomersHaveACurrentChat() {
        given(conversations.findFirstByCustomerIdAndStatusNot(CUSTOMER, ConversationStatus.CLOSED))
                .willReturn(Optional.empty());

        assertThat(service.current(CUSTOMER_CALLER)).isEmpty();
        assertThatThrownBy(() -> service.current(ChatCaller.guest("x"))).isInstanceOf(ForbiddenException.class);
    }

    // SCRUM-75: files.

    private static final byte[] PNG = ChatFilesTest.PNG;

    private void filesAreSaved() {
        given(attachments.save(any())).willAnswer(call -> {
            ChatAttachment file = call.getArgument(0);
            ReflectionTestUtils.setField(file, "id", 7L);
            return file;
        });
    }

    @Test
    void aCustomerSendsAnImageWithText() {
        customerChat(ConversationStatus.ACTIVE, AGENT);
        filesAreSaved();

        MessageView sent = service.sendFile(CUSTOMER_CALLER, 5L, "../photos/damaged.png", PNG, " The box was open ");

        assertThat(sent.text()).isEqualTo("The box was open");
        assertThat(sent.attachment()).isEqualTo(new AttachmentView(7L, "damaged.png", "image/png", PNG.length));
        ArgumentCaptor<ChatAttachment> stored = ArgumentCaptor.forClass(ChatAttachment.class);
        verify(attachments).save(stored.capture());
        assertThat(stored.getValue().getMessageId()).isEqualTo(sent.id());
        assertThat(stored.getValue().getContentType()).isEqualTo("image/png");
        verify(events).publishEvent(new ChatEvent.MessagePosted(5L, sent));
    }

    @Test
    void aFileWithoutTextIsAMessageWithoutText() {
        customerChat(ConversationStatus.ACTIVE, AGENT);
        filesAreSaved();

        assertThat(service.sendFile(AGENT_CALLER, 5L, "label.pdf", ChatFilesTest.PDF, "  ").text()).isNull();
    }

    @Test
    void aWrongFileOrAClosedChatSavesNothing() {
        customerChat(ConversationStatus.ACTIVE, AGENT);
        assertThatThrownBy(() -> service.sendFile(CUSTOMER_CALLER, 5L, "x.png", "<html>".getBytes(), null))
                .isInstanceOf(FieldValidationException.class);

        customerChat(ConversationStatus.CLOSED, AGENT);
        assertThatThrownBy(() -> service.sendFile(CUSTOMER_CALLER, 5L, "x.png", PNG, null))
                .isInstanceOf(ConflictException.class);
        assertThat(saved).isEmpty();
        verify(attachments, never()).save(any());
    }

    @Test
    void onlyTheTwoSidesOfTheChatOpenItsFiles() {
        customerChat(ConversationStatus.ACTIVE, AGENT);
        ChatAttachment file = new ChatAttachment(40L, "damaged.png", "image/png", PNG);
        given(attachments.findById(7L)).willReturn(Optional.of(file));
        ChatMessage message = new ChatMessage(5L, MessageSender.CUSTOMER, CUSTOMER, null, Instant.now());
        given(messages.findById(40L)).willReturn(Optional.of(message));

        assertThat(service.openFile(CUSTOMER_CALLER, 7L)).isSameAs(file);
        assertThat(service.openFile(AGENT_CALLER, 7L)).isSameAs(file);
        assertThatThrownBy(() -> service.openFile(OTHER_AGENT_CALLER, 7L)).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> service.openFile(ChatCaller.user(99L, Role.CUSTOMER), 7L))
                .isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> service.openFile(ChatCaller.guest("x"), 7L)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void anAgentWhoHasNotClaimedAWaitingChatCannotOpenItsFiles() {
        customerChat(ConversationStatus.WAITING, null);
        given(attachments.findById(7L)).willReturn(Optional.of(new ChatAttachment(40L, "a.png", "image/png", PNG)));
        given(messages.findById(40L)).willReturn(
                Optional.of(new ChatMessage(5L, MessageSender.CUSTOMER, CUSTOMER, null, Instant.now())));

        assertThat(service.canWatch(AGENT_CALLER, 5L)).isTrue();
        assertThatThrownBy(() -> service.openFile(AGENT_CALLER, 7L)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void messageListsCarryTheirFiles() {
        customerChat(ConversationStatus.ACTIVE, AGENT);
        ChatMessage withFile = new ChatMessage(5L, MessageSender.CUSTOMER, CUSTOMER, null, Instant.now());
        ReflectionTestUtils.setField(withFile, "id", 40L);
        saved.add(withFile);
        given(attachments.findInfoByMessageIdIn(List.of(40L)))
                .willReturn(List.of(new AttachmentInfo(7L, 40L, "damaged.png", "image/png", 12)));

        ChatThread thread = service.get(CUSTOMER_CALLER, 5L);

        assertThat(thread.messages().get(0).attachment())
                .isEqualTo(new AttachmentView(7L, "damaged.png", "image/png", 12));
    }
}
