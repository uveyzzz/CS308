package com.cs308.store.chat;

/** Who wrote a chat message. Guests count as CUSTOMER; SYSTEM lines are written by the backend. */
public enum MessageSender {
    CUSTOMER,
    AGENT,
    SYSTEM
}
