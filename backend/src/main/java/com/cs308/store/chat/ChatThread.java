package com.cs308.store.chat;

import java.util.List;

/** A chat with all its messages, oldest first: what a page reads once before following the socket. */
public record ChatThread(ConversationView conversation, List<MessageView> messages) {
}
