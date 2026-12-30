-- SCRUM-75: files in the live chat (requirement 13): a PDF, an image or a video per message.
-- The file is kept in the database so the chat works the same on every machine and on Supabase,
-- with no file storage to set up. The limits (25 MB at most) are checked by ChatFiles before saving.
CREATE TABLE chat_attachments (
    id           BIGSERIAL    PRIMARY KEY,
    message_id   BIGINT       NOT NULL UNIQUE REFERENCES chat_messages(id),
    file_name    VARCHAR(255) NOT NULL,
    -- Decided from the file's first bytes, never taken from the upload's own header.
    content_type VARCHAR(100) NOT NULL,
    size_bytes   BIGINT       NOT NULL CHECK (size_bytes > 0),
    data         BYTEA        NOT NULL
);

-- Keep the Supabase Data API out of this table (see V1).
ALTER TABLE chat_attachments ENABLE ROW LEVEL SECURITY;
