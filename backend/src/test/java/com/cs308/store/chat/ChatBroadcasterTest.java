package com.cs308.store.chat;

import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;

/** SCRUM-72: what each chat event sends, and where. */
class ChatBroadcasterTest {

    private final SimpMessagingTemplate template = mock(SimpMessagingTemplate.class);
    private final ChatService chatService = mock(ChatService.class);
    private final ChatBroadcaster broadcaster = new ChatBroadcaster(template, chatService);

    private static final ConversationView CONVERSATION = new ConversationView(5L, ConversationStatus.ACTIVE,
            "Ayse Yilmaz", false, "Mert Kaya", Instant.EPOCH, Instant.EPOCH, null);
    private static final MessageView MESSAGE = new MessageView(40L, 5L, MessageSender.AGENT, "Mert Kaya", "Hi",
            Instant.EPOCH, null);

    @Test
    void messagesClaimsAndClosesGoToTheChatsTopic() {
        broadcaster.on(new ChatEvent.MessagePosted(5L, MESSAGE));
        broadcaster.on(new ChatEvent.Claimed(5L, CONVERSATION));
        broadcaster.on(new ChatEvent.Closed(5L, CONVERSATION));

        verify(template).convertAndSend("/topic/chat/5", new ChatBroadcaster.SocketEvent("MESSAGE", MESSAGE, null, null));
        verify(template).convertAndSend("/topic/chat/5",
                new ChatBroadcaster.SocketEvent("CLAIMED", null, CONVERSATION, null));
        verify(template).convertAndSend("/topic/chat/5",
                new ChatBroadcaster.SocketEvent("CLOSED", null, CONVERSATION, null));
    }

    @Test
    void aQueueChangeSendsTheWholeQueueToAgents() {
        List<QueueItem> queue = List.of(new QueueItem(CONVERSATION, MESSAGE));
        given(chatService.queue()).willReturn(queue);

        broadcaster.on(new ChatEvent.QueueChanged(5L));

        verify(template).convertAndSend("/topic/support/queue", new ChatBroadcaster.SocketEvent("QUEUE", null, null, queue));
    }
}
