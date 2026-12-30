package com.cs308.store.chat;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * POST /api/chat/conversations.
 *
 * @param name only for guests, who are otherwise unknown; ignored for customers
 */
public record StartChatRequest(
        @NotBlank(message = "Write a message") @Size(max = 2000, message = "Keep the message under 2000 characters") String text,
        @Size(max = 100, message = "Keep the name under 100 characters") String name) {
}
