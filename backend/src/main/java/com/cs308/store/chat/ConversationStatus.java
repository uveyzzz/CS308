package com.cs308.store.chat;

/** Where a chat is (requirement 13): in the agents' queue, being answered by one agent, or over. */
public enum ConversationStatus {
    WAITING,
    ACTIVE,
    CLOSED
}
