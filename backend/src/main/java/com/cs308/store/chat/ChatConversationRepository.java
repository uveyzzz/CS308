package com.cs308.store.chat;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChatConversationRepository extends JpaRepository<ChatConversation, Long> {

    /** The customer's open chat; the unique index in V14 allows at most one. */
    Optional<ChatConversation> findFirstByCustomerIdAndStatusNot(Long customerId, ConversationStatus status);

    /** A guest's open chat, found by the hash of their token. */
    Optional<ChatConversation> findFirstByGuestTokenHashAndStatusNot(String guestTokenHash, ConversationStatus status);

    /** The agents' queue: oldest first, so nobody waits behind people who came later. */
    List<ChatConversation> findByStatusOrderByCreatedAtAscIdAsc(ConversationStatus status);

    List<ChatConversation> findByAgentIdAndStatusOrderByClaimedAtAscIdAsc(Long agentId, ConversationStatus status);

    /**
     * Gives a waiting chat to an agent in one UPDATE. When two agents claim the same chat at the
     * same time, the database lets only one of them change the row; the other gets 0.
     *
     * @return 1 if this agent got the chat, 0 if it was no longer waiting
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            UPDATE ChatConversation c SET c.agentId = :agentId, c.status = :active, c.claimedAt = :now
            WHERE c.id = :id AND c.status = :waiting
            """)
    int claim(@Param("id") long id, @Param("agentId") long agentId, @Param("now") Instant now,
            @Param("active") ConversationStatus active, @Param("waiting") ConversationStatus waiting);
}
