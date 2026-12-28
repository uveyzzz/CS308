package com.cs308.store.chat;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {

    List<ChatMessage> findByConversationIdOrderByIdAsc(Long conversationId);

    /** The newest message of each of the given chats, in one query, for the queue's preview. */
    @Query("""
            SELECT m FROM ChatMessage m WHERE m.id IN (
                SELECT max(n.id) FROM ChatMessage n WHERE n.conversationId IN :conversationIds
                GROUP BY n.conversationId)
            """)
    List<ChatMessage> findLatestOf(@Param("conversationIds") Collection<Long> conversationIds);
}
