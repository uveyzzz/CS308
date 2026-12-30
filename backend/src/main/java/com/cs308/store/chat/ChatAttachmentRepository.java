package com.cs308.store.chat;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChatAttachmentRepository extends JpaRepository<ChatAttachment, Long> {

    /** The files of the given messages, without their bytes. */
    @Query("""
            SELECT new com.cs308.store.chat.AttachmentInfo(a.id, a.messageId, a.fileName, a.contentType, a.sizeBytes)
            FROM ChatAttachment a WHERE a.messageId IN :messageIds
            """)
    List<AttachmentInfo> findInfoByMessageIdIn(@Param("messageIds") Collection<Long> messageIds);
}
