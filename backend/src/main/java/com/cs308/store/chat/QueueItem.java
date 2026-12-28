package com.cs308.store.chat;

/** A chat in an agent's list, with its newest message as a preview. */
public record QueueItem(ConversationView conversation, MessageView lastMessage) {
}
