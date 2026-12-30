package com.cs308.store.chat;

import java.time.Instant;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.common.ConflictException;
import com.cs308.store.common.FieldValidationException;
import com.cs308.store.common.ForbiddenException;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.user.User;
import com.cs308.store.user.UserRepository;

/**
 * Live chat between customers (or guests) and support agents (requirement 13, SCRUM-72).
 *
 * Who may do what:
 * <ul>
 * <li>Guests and customers start a chat and read, write and close only their own.</li>
 * <li>Any support agent can read a waiting chat, to decide whether to take it. After an agent
 * claims it, only that agent can read it, write in it and close it.</li>
 * <li>Other staff cannot use the chat.</li>
 * </ul>
 * A chat the caller may not read answers 404, the same as one that does not exist, so ids tell
 * outsiders nothing.
 */
@Service
public class ChatService {

    private static final String NOT_FOUND = "Chat not found";

    private final ChatConversationRepository conversations;
    private final ChatMessageRepository messages;
    private final ChatAttachmentRepository attachments;
    private final UserRepository users;
    private final ApplicationEventPublisher events;

    public ChatService(ChatConversationRepository conversations, ChatMessageRepository messages,
            ChatAttachmentRepository attachments, UserRepository users, ApplicationEventPublisher events) {
        this.conversations = conversations;
        this.messages = messages;
        this.attachments = attachments;
        this.users = users;
        this.events = events;
    }

    /**
     * Starts a chat with its first message. If the caller already has an open chat (a customer's,
     * or the guest's whose token is sent), the message is added to that one instead.
     *
     * @param guestName required for a guest's new chat
     */
    @Transactional
    public StartChatResponse start(ChatCaller caller, String guestName, String text) {
        if (!caller.isGuest() && !caller.isCustomer()) {
            throw new ForbiddenException("Only customers and guests can start a support chat");
        }
        Optional<ChatConversation> open = caller.isGuest()
                ? Optional.ofNullable(caller.guestToken()).filter(token -> !token.isBlank())
                        .flatMap(token -> conversations.findFirstByGuestTokenHashAndStatusNot(GuestTokens.hash(token),
                                ConversationStatus.CLOSED))
                : conversations.findFirstByCustomerIdAndStatusNot(caller.userId(), ConversationStatus.CLOSED);
        if (open.isPresent()) {
            post(open.get(), MessageSender.CUSTOMER, caller.userId(), text);
            return new StartChatResponse(view(open.get()), messageViews(open.get()), null);
        }

        Instant now = Instant.now();
        String guestToken = null;
        ChatConversation conversation;
        if (caller.isGuest()) {
            String name = guestName == null ? "" : guestName.trim();
            if (name.isEmpty()) {
                throw new FieldValidationException("name", "Enter your name");
            }
            guestToken = GuestTokens.newToken();
            conversation = ChatConversation.forGuest(name, GuestTokens.hash(guestToken), now);
        } else {
            conversation = ChatConversation.forCustomer(caller.userId(), now);
        }
        conversation = conversations.save(conversation);
        post(conversation, MessageSender.CUSTOMER, caller.userId(), text);
        events.publishEvent(new ChatEvent.QueueChanged(conversation.getId()));
        return new StartChatResponse(view(conversation), messageViews(conversation), guestToken);
    }

    /** The customer's open chat, if they have one. */
    @Transactional(readOnly = true)
    public Optional<ChatThread> current(ChatCaller caller) {
        if (!caller.isCustomer()) {
            throw new ForbiddenException("Only customers have a saved chat; guests use the chat id and token");
        }
        return conversations.findFirstByCustomerIdAndStatusNot(caller.userId(), ConversationStatus.CLOSED)
                .map(conversation -> new ChatThread(view(conversation), messageViews(conversation)));
    }

    @Transactional(readOnly = true)
    public ChatThread get(ChatCaller caller, long conversationId) {
        ChatConversation conversation = readable(caller, conversationId);
        return new ChatThread(view(conversation), messageViews(conversation));
    }

    /** True if the caller may follow the chat live (the same rule as reading it). */
    @Transactional(readOnly = true)
    public boolean canWatch(ChatCaller caller, long conversationId) {
        return conversations.findById(conversationId).filter(c -> canRead(caller, c)).isPresent();
    }

    @Transactional
    public MessageView send(ChatCaller caller, long conversationId, String text) {
        ChatConversation conversation = writable(caller, conversationId);
        return post(conversation, caller.isAgent() ? MessageSender.AGENT : MessageSender.CUSTOMER, caller.userId(),
                text);
    }

    /**
     * Sends a file, with an optional text, as one message (SCRUM-75). The same people as for text
     * messages may do it. The file is checked by {@link ChatFiles#check}: 400 for another type, or
     * when it is larger than its kind allows.
     */
    @Transactional
    public MessageView sendFile(ChatCaller caller, long conversationId, String fileName, byte[] data, String text) {
        ChatConversation conversation = writable(caller, conversationId);
        ChatFiles.Kind kind = ChatFiles.check(data);
        if (text != null && text.trim().length() > 2000) {
            throw new FieldValidationException("text", "Keep the message under 2000 characters");
        }
        String body = text == null || text.isBlank() ? null : text.trim();
        ChatMessage message = messages.save(new ChatMessage(conversation.getId(),
                caller.isAgent() ? MessageSender.AGENT : MessageSender.CUSTOMER, caller.userId(), body,
                Instant.now()));
        ChatAttachment file = attachments.save(
                new ChatAttachment(message.getId(), ChatFiles.safeName(fileName), kind.contentType(), data));
        AttachmentView attachment = new AttachmentView(file.getId(), file.getFileName(), file.getContentType(),
                file.getSizeBytes());
        MessageView view = messageView(message, conversation, names(List.of(conversation), List.of(message)),
                attachment);
        events.publishEvent(new ChatEvent.MessagePosted(conversation.getId(), view));
        return view;
    }

    /**
     * A chat's file, for the two sides of the chat only: its customer or guest, and the agent who
     * claimed it. Anyone else gets a 404, like for a file that does not exist.
     */
    @Transactional(readOnly = true)
    public ChatAttachment openFile(ChatCaller caller, long attachmentId) {
        ChatAttachment file = attachments.findById(attachmentId)
                .orElseThrow(() -> new NotFoundException("File not found"));
        boolean allowed = messages.findById(file.getMessageId())
                .flatMap(message -> conversations.findById(message.getConversationId()))
                .filter(conversation -> isOneOfTheTwoSides(caller, conversation))
                .isPresent();
        if (!allowed) {
            throw new NotFoundException("File not found");
        }
        return file;
    }

    /** Ends the chat for both sides. Closing a closed chat changes nothing. */
    @Transactional
    public ConversationView close(ChatCaller caller, long conversationId) {
        ChatConversation conversation = readable(caller, conversationId);
        if (!conversation.isOpen()) {
            return view(conversation);
        }
        if (caller.isAgent() && !caller.userId().equals(conversation.getAgentId())) {
            throw new ConflictException("Claim this chat before you close it");
        }
        boolean wasWaiting = conversation.getStatus() == ConversationStatus.WAITING;
        conversation.close(Instant.now());
        post(conversation, MessageSender.SYSTEM, null, "The chat was closed.");
        ConversationView view = view(conversation);
        events.publishEvent(new ChatEvent.Closed(conversation.getId(), view));
        if (wasWaiting) {
            events.publishEvent(new ChatEvent.QueueChanged(conversation.getId()));
        }
        return view;
    }

    /** Waiting chats, oldest first, for every support agent. */
    @Transactional(readOnly = true)
    public List<QueueItem> queue() {
        return withLastMessages(conversations.findByStatusOrderByCreatedAtAscIdAsc(ConversationStatus.WAITING));
    }

    /** The chats the agent is answering now. */
    @Transactional(readOnly = true)
    public List<QueueItem> mine(long agentId) {
        return withLastMessages(
                conversations.findByAgentIdAndStatusOrderByClaimedAtAscIdAsc(agentId, ConversationStatus.ACTIVE));
    }

    /**
     * Gives a waiting chat to the agent. Only one of two agents claiming at the same time gets
     * it; the other gets a 409.
     */
    @Transactional
    public ConversationView claim(long agentId, long conversationId) {
        int claimed = conversations.claim(conversationId, agentId, Instant.now(), ConversationStatus.ACTIVE,
                ConversationStatus.WAITING);
        ChatConversation conversation = conversations.findById(conversationId)
                .orElseThrow(() -> new NotFoundException(NOT_FOUND));
        if (claimed == 0) {
            throw new ConflictException(conversation.isOpen() ? "Another agent already took this chat"
                    : "This chat is closed");
        }
        String agentName = users.findById(agentId).map(User::getFullName).orElse("An agent");
        post(conversation, MessageSender.SYSTEM, null, firstName(agentName) + " from support joined the chat.");
        ConversationView view = view(conversation);
        events.publishEvent(new ChatEvent.Claimed(conversation.getId(), view));
        events.publishEvent(new ChatEvent.QueueChanged(conversation.getId()));
        return view;
    }

    /**
     * The chat, if the caller may read it; otherwise a 404. Used by the customer details and the
     * files of a chat as well.
     */
    @Transactional(readOnly = true)
    public ChatConversation readable(ChatCaller caller, long conversationId) {
        return conversations.findById(conversationId)
                .filter(conversation -> canRead(caller, conversation))
                .orElseThrow(() -> new NotFoundException(NOT_FOUND));
    }

    /**
     * The chat, if the caller may write in it now: its customer or guest while it is open, or the
     * agent who claimed it while it is active.
     */
    @Transactional(readOnly = true)
    public ChatConversation writable(ChatCaller caller, long conversationId) {
        ChatConversation conversation = readable(caller, conversationId);
        if (!conversation.isOpen()) {
            throw new ConflictException("This chat is closed");
        }
        if (caller.isAgent() && !caller.userId().equals(conversation.getAgentId())) {
            throw new ConflictException("Claim this chat before you answer");
        }
        return conversation;
    }

    /** Saves a message and tells the subscribers about it. */
    @Transactional
    public MessageView post(ChatConversation conversation, MessageSender sender, Long senderId, String text) {
        ChatMessage message = messages.save(new ChatMessage(conversation.getId(), sender, senderId,
                text == null ? null : text.trim(), Instant.now()));
        MessageView view = messageView(message, conversation, names(List.of(conversation), List.of(message)), null);
        events.publishEvent(new ChatEvent.MessagePosted(conversation.getId(), view));
        return view;
    }

    /** The customer or guest of the chat, or the agent who claimed it; not other agents. */
    private boolean isOneOfTheTwoSides(ChatCaller caller, ChatConversation conversation) {
        if (caller.isAgent()) {
            return caller.userId().equals(conversation.getAgentId());
        }
        return canRead(caller, conversation);
    }

    private boolean canRead(ChatCaller caller, ChatConversation conversation) {
        if (caller.isGuest()) {
            return conversation.isGuest() && GuestTokens.matches(caller.guestToken(), conversation.getGuestTokenHash());
        }
        if (caller.isCustomer()) {
            return caller.userId().equals(conversation.getCustomerId());
        }
        if (caller.isAgent()) {
            return conversation.getStatus() == ConversationStatus.WAITING
                    || caller.userId().equals(conversation.getAgentId());
        }
        return false;
    }

    private List<QueueItem> withLastMessages(List<ChatConversation> list) {
        if (list.isEmpty()) {
            return List.of();
        }
        Map<Long, ChatMessage> latest = messages.findLatestOf(list.stream().map(ChatConversation::getId).toList())
                .stream().collect(Collectors.toMap(ChatMessage::getConversationId, Function.identity()));
        Map<Long, String> names = names(list, latest.values());
        Map<Long, AttachmentView> files = attachmentsOf(latest.values());
        return list.stream()
                .map(conversation -> {
                    ChatMessage last = latest.get(conversation.getId());
                    return new QueueItem(view(conversation, names),
                            last == null ? null : messageView(last, conversation, names, files.get(last.getId())));
                })
                .toList();
    }

    private List<MessageView> messageViews(ChatConversation conversation) {
        List<ChatMessage> list = messages.findByConversationIdOrderByIdAsc(conversation.getId());
        Map<Long, String> names = names(List.of(conversation), list);
        Map<Long, AttachmentView> files = attachmentsOf(list);
        return list.stream()
                .map(message -> messageView(message, conversation, names, files.get(message.getId())))
                .toList();
    }

    /** The files of the given messages by message id, in one query and without their bytes. */
    private Map<Long, AttachmentView> attachmentsOf(Collection<ChatMessage> messageList) {
        if (messageList.isEmpty()) {
            return Map.of();
        }
        return attachments.findInfoByMessageIdIn(messageList.stream().map(ChatMessage::getId).toList()).stream()
                .collect(Collectors.toMap(AttachmentInfo::messageId, AttachmentInfo::view));
    }

    ConversationView view(ChatConversation conversation) {
        return view(conversation, names(List.of(conversation), List.of()));
    }

    private static ConversationView view(ChatConversation c, Map<Long, String> names) {
        return new ConversationView(c.getId(), c.getStatus(), customerName(c, names), c.isGuest(),
                c.getAgentId() == null ? null : names.get(c.getAgentId()), c.getCreatedAt(), c.getClaimedAt(),
                c.getClosedAt());
    }

    private static MessageView messageView(ChatMessage message, ChatConversation conversation,
            Map<Long, String> names, AttachmentView attachment) {
        String senderName = switch (message.getSender()) {
            case CUSTOMER -> customerName(conversation, names);
            case AGENT -> names.get(message.getSenderId());
            case SYSTEM -> null;
        };
        return new MessageView(message.getId(), message.getConversationId(), message.getSender(), senderName,
                message.getBody(), message.getSentAt(), attachment);
    }

    private static String customerName(ChatConversation conversation, Map<Long, String> names) {
        return conversation.isGuest() ? conversation.getGuestName() : names.get(conversation.getCustomerId());
    }

    /** The full names of every customer, agent and sender involved, in one query. */
    private Map<Long, String> names(Collection<ChatConversation> list, Collection<ChatMessage> messageList) {
        Set<Long> ids = new HashSet<>();
        for (ChatConversation conversation : list) {
            if (conversation.getCustomerId() != null) {
                ids.add(conversation.getCustomerId());
            }
            if (conversation.getAgentId() != null) {
                ids.add(conversation.getAgentId());
            }
        }
        for (ChatMessage message : messageList) {
            if (message.getSenderId() != null) {
                ids.add(message.getSenderId());
            }
        }
        if (ids.isEmpty()) {
            return Map.of();
        }
        return users.findAllById(ids).stream().collect(Collectors.toMap(User::getId, User::getFullName));
    }

    private static String firstName(String fullName) {
        String trimmed = fullName.trim();
        int space = trimmed.indexOf(' ');
        return space < 0 ? trimmed : trimmed.substring(0, space);
    }
}
