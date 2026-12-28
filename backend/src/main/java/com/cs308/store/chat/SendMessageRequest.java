package com.cs308.store.chat;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** POST /api/chat/conversations/{id}/messages. */
public record SendMessageRequest(
        @NotBlank(message = "Write a message") @Size(max = 2000, message = "Keep the message under 2000 characters") String text) {
}
