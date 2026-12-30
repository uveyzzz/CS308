package com.cs308.store.chat;

import java.time.Instant;

/**
 * A chat as the API shows it (docs/LIVE_CHAT.md). No ids of users and never the guest's token.
 *
 * @param customerName the customer's full name, or the name the guest gave
 * @param agentName    null until an agent claims the chat
 */
public record ConversationView(Long id, ConversationStatus status, String customerName, boolean guest,
        String agentName, Instant createdAt, Instant claimedAt, Instant closedAt) {
}
