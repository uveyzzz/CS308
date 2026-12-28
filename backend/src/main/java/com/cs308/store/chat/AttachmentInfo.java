package com.cs308.store.chat;

/** A chat file without its bytes, for lists of messages. */
public record AttachmentInfo(Long id, Long messageId, String fileName, String contentType, long size) {

    public AttachmentView view() {
        return new AttachmentView(id, fileName, contentType, size);
    }
}
