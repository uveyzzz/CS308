package com.cs308.store.chat;

/**
 * Something that happened in a chat. ChatService publishes these and {@link ChatBroadcaster}
 * pushes them to the WebSocket subscribers once the transaction has committed, so nobody is told
 * about a message that was rolled back.
 */
public sealed interface ChatEvent {

    long conversationId();

    record MessagePosted(long conversationId, MessageView message) implements ChatEvent {
    }

    record Claimed(long conversationId, ConversationView conversation) implements ChatEvent {
    }

    record Closed(long conversationId, ConversationView conversation) implements ChatEvent {
    }

    /** The agents' queue changed (a chat arrived, was claimed or was closed while waiting). */
    record QueueChanged(long conversationId) implements ChatEvent {
    }
}
