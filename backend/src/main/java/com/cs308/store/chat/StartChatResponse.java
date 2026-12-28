package com.cs308.store.chat;

import java.util.List;

/**
 * The answer to starting a chat.
 *
 * @param guestToken only for a guest's new chat: the secret for X-Chat-Token. It is not stored,
 *                   so this is the only time it is sent.
 */
public record StartChatResponse(ConversationView conversation, List<MessageView> messages, String guestToken) {
}
