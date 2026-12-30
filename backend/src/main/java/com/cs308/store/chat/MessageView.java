package com.cs308.store.chat;

import java.time.Instant;

/**
 * A chat message as the API shows it.
 *
 * @param senderName the customer's or guest's name, the agent's name, or null for SYSTEM lines
 */
public record MessageView(Long id, Long conversationId, MessageSender sender, String senderName, String text,
        Instant sentAt) {
}
