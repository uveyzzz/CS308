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

/** One line of a chat. Messages are never edited, so this class has no setters. */
@Entity
@Table(name = "chat_messages")
public class ChatMessage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, updatable = false)
    private Long conversationId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10, updatable = false)
    private MessageSender sender;

    /** The customer or agent who wrote it; null for guests and SYSTEM lines. */
    @Column(updatable = false)
    private Long senderId;

    @Column(length = 2000, updatable = false)
    private String body;

    @Column(nullable = false, updatable = false)
    private Instant sentAt;

    /** JPA needs an empty constructor. */
    protected ChatMessage() {
    }

    public ChatMessage(long conversationId, MessageSender sender, Long senderId, String body, Instant sentAt) {
        this.conversationId = conversationId;
        this.sender = sender;
        this.senderId = senderId;
        this.body = body;
        this.sentAt = sentAt;
    }

    public Long getId() {
        return id;
    }

    public Long getConversationId() {
        return conversationId;
    }

    public MessageSender getSender() {
        return sender;
    }

    public Long getSenderId() {
        return senderId;
    }

    public String getBody() {
        return body;
    }

    public Instant getSentAt() {
        return sentAt;
    }
}
