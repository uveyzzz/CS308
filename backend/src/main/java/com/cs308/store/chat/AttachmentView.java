package com.cs308.store.chat;

/**
 * The file of a message as the API shows it (SCRUM-75). The file itself is at
 * GET /api/chat/attachments/{id}.
 *
 * @param size in bytes
 */
public record AttachmentView(Long id, String fileName, String contentType, long size) {
}
