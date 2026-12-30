-- SCRUM-72: live chat between customers (or guests) and support agents (requirement 13).
-- See docs/LIVE_CHAT.md for the API on top of these tables.

CREATE TABLE chat_conversations (
    id               BIGSERIAL    PRIMARY KEY,
    customer_id      BIGINT       REFERENCES users(id),  -- null for a guest
    guest_name       VARCHAR(100),                       -- only for a guest
    -- SHA-256 of the guest's secret token, in hex. The token itself is only ever sent to the guest.
    guest_token_hash VARCHAR(64),
    agent_id         BIGINT       REFERENCES users(id),  -- set when an agent claims the chat
    status           VARCHAR(20)  NOT NULL DEFAULT 'WAITING'
                     CHECK (status IN ('WAITING', 'ACTIVE', 'CLOSED')),
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    claimed_at       TIMESTAMPTZ,
    closed_at        TIMESTAMPTZ,
    -- A chat is either a customer's or a guest's, never both.
    CONSTRAINT chat_conversations_owner_check CHECK (
        (customer_id IS NOT NULL AND guest_name IS NULL AND guest_token_hash IS NULL)
        OR (customer_id IS NULL AND guest_name IS NOT NULL AND guest_token_hash IS NOT NULL)),
    -- Waiting chats have no agent; active ones have one.
    CONSTRAINT chat_conversations_agent_check CHECK (
        (status = 'WAITING' AND agent_id IS NULL) OR (status = 'ACTIVE' AND agent_id IS NOT NULL)
        OR status = 'CLOSED')
);

-- The agents' queue: waiting chats, oldest first.
CREATE INDEX idx_chat_conversations_status_created ON chat_conversations(status, created_at);
-- A customer's open chat, and an agent's own chats.
CREATE INDEX idx_chat_conversations_customer_id ON chat_conversations(customer_id);
CREATE INDEX idx_chat_conversations_agent_id    ON chat_conversations(agent_id);
-- At most one open chat per customer, even if two requests arrive at the same time.
CREATE UNIQUE INDEX uq_chat_conversations_open_customer ON chat_conversations(customer_id)
    WHERE customer_id IS NOT NULL AND status <> 'CLOSED';

CREATE TABLE chat_messages (
    id              BIGSERIAL    PRIMARY KEY,
    conversation_id BIGINT       NOT NULL REFERENCES chat_conversations(id),
    sender          VARCHAR(10)  NOT NULL CHECK (sender IN ('CUSTOMER', 'AGENT', 'SYSTEM')),
    sender_id       BIGINT       REFERENCES users(id),   -- null for guests and SYSTEM
    body            VARCHAR(2000),                       -- null when a message is only a file (SCRUM-75)
    sent_at         TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_chat_messages_conversation_id ON chat_messages(conversation_id, id);

-- Keep the Supabase Data API out of these tables (see V1).
ALTER TABLE chat_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
