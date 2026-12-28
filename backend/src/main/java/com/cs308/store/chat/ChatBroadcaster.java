package com.cs308.store.chat;

import java.util.List;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Pushes chat events to the WebSocket subscribers (docs/LIVE_CHAT.md). It runs after the
 * transaction has committed, so a client that reloads on an event always finds what it was told.
 */
@Component
public class ChatBroadcaster {

    public static final String QUEUE_TOPIC = "/topic/support/queue";
    public static final String CHAT_TOPIC_PREFIX = "/topic/chat/";

    private final SimpMessagingTemplate template;
    private final ChatService chatService;

    public ChatBroadcaster(SimpMessagingTemplate template, ChatService chatService) {
        this.template = template;
        this.chatService = chatService;
    }

    /** What subscribers receive. Only the fields of its type are sent. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record SocketEvent(String type, MessageView message, ConversationView conversation,
            List<QueueItem> queue) {
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void on(ChatEvent event) {
        switch (event) {
            case ChatEvent.MessagePosted posted -> toChat(posted.conversationId(),
                    new SocketEvent("MESSAGE", posted.message(), null, null));
            case ChatEvent.Claimed claimed -> toChat(claimed.conversationId(),
                    new SocketEvent("CLAIMED", null, claimed.conversation(), null));
            case ChatEvent.Closed closed -> toChat(closed.conversationId(),
                    new SocketEvent("CLOSED", null, closed.conversation(), null));
            case ChatEvent.QueueChanged changed -> template.convertAndSend(QUEUE_TOPIC,
                    new SocketEvent("QUEUE", null, null, chatService.queue()));
        }
    }

    private void toChat(long conversationId, SocketEvent socketEvent) {
        template.convertAndSend(CHAT_TOPIC_PREFIX + conversationId, socketEvent);
    }
}
