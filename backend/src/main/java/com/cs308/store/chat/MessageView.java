package com.cs308.store.chat;

import java.time.Instant;

/**
 * A chat message as the API shows it.
 *
 * @param senderName the customer's or guest's name, the agent's name, or null for SYSTEM lines
 * @param text       null when the message is only a file
 * @param attachment the message's file (SCRUM-75), or null
 */
public record MessageView(Long id, Long conversationId, MessageSender sender, String senderName, String text,
        Instant sentAt, AttachmentView attachment) {
}
