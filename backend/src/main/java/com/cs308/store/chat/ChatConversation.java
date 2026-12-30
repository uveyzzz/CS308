package com.cs308.store.chat;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * One support chat (requirement 13, SCRUM-72): a customer's or a guest's, never both.
 * An agent is set by {@link ChatConversationRepository#claim}, which cannot let two agents in.
 */
@Entity
@Table(name = "chat_conversations")
public class ChatConversation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(updatable = false)
    private Long customerId;

    @Column(length = 100, updatable = false)
    private String guestName;

    @Column(length = 64, updatable = false)
    private String guestTokenHash;

    @Column
    private Long agentId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ConversationStatus status;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column
    private Instant claimedAt;

    @Column
    private Instant closedAt;

    /** JPA needs an empty constructor. */
    protected ChatConversation() {
    }

    private ChatConversation(Long customerId, String guestName, String guestTokenHash, Instant now) {
        this.customerId = customerId;
        this.guestName = guestName;
        this.guestTokenHash = guestTokenHash;
        this.status = ConversationStatus.WAITING;
        this.createdAt = now;
    }

    public static ChatConversation forCustomer(long customerId, Instant now) {
        return new ChatConversation(customerId, null, null, now);
    }

    /** @param guestTokenHash see {@link GuestTokens#hash}; the token itself is never stored */
    public static ChatConversation forGuest(String guestName, String guestTokenHash, Instant now) {
        return new ChatConversation(null, guestName, guestTokenHash, now);
    }

    public void close(Instant now) {
        this.status = ConversationStatus.CLOSED;
        this.closedAt = now;
    }

    public boolean isGuest() {
        return customerId == null;
    }

    public boolean isOpen() {
        return status != ConversationStatus.CLOSED;
    }

    public Long getId() {
        return id;
    }

    public Long getCustomerId() {
        return customerId;
    }

    public String getGuestName() {
        return guestName;
    }

    public String getGuestTokenHash() {
        return guestTokenHash;
    }

    public Long getAgentId() {
        return agentId;
    }

    public ConversationStatus getStatus() {
        return status;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getClaimedAt() {
        return claimedAt;
    }

    public Instant getClosedAt() {
        return closedAt;
    }
}
