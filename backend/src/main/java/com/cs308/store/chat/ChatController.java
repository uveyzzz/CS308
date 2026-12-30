package com.cs308.store.chat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import jakarta.validation.Valid;

/**
 * The chat as customers, guests and agents use it (requirement 13, docs/LIVE_CHAT.md).
 * SecurityConfig lets everyone reach these paths, because guests have no login; ChatService
 * decides from the token or the X-Chat-Token header what each caller may do.
 */
@RestController
@RequestMapping("/api/chat")
public class ChatController {

    private final ChatService chatService;

    public ChatController(ChatService chatService) {
        this.chatService = chatService;
    }

    /** POST /api/chat/conversations: 201 with the chat; a guest also gets their token, once. */
    @PostMapping("/conversations")
    public ResponseEntity<StartChatResponse> start(@Valid @RequestBody StartChatRequest body,
            Authentication authentication,
            @RequestHeader(value = ChatCaller.GUEST_TOKEN_HEADER, required = false) String guestToken) {
        StartChatResponse started = chatService.start(ChatCaller.of(authentication, guestToken), body.name(),
                body.text());
        return ResponseEntity.status(HttpStatus.CREATED).body(started);
    }

    /** GET /api/chat/conversations/current: the customer's open chat, or 204 if there is none. */
    @GetMapping("/conversations/current")
    public ResponseEntity<ChatThread> current(Authentication authentication) {
        return chatService.current(ChatCaller.of(authentication, null))
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping("/conversations/{id}")
    public ChatThread get(@PathVariable long id, Authentication authentication,
            @RequestHeader(value = ChatCaller.GUEST_TOKEN_HEADER, required = false) String guestToken) {
        return chatService.get(ChatCaller.of(authentication, guestToken), id);
    }

    @PostMapping("/conversations/{id}/messages")
    public ResponseEntity<MessageView> send(@PathVariable long id, @Valid @RequestBody SendMessageRequest body,
            Authentication authentication,
            @RequestHeader(value = ChatCaller.GUEST_TOKEN_HEADER, required = false) String guestToken) {
        MessageView message = chatService.send(ChatCaller.of(authentication, guestToken), id, body.text());
        return ResponseEntity.status(HttpStatus.CREATED).body(message);
    }

    @PostMapping("/conversations/{id}/close")
    public ConversationView close(@PathVariable long id, Authentication authentication,
            @RequestHeader(value = ChatCaller.GUEST_TOKEN_HEADER, required = false) String guestToken) {
        return chatService.close(ChatCaller.of(authentication, guestToken), id);
    }

    /**
     * POST /api/chat/conversations/{id}/attachments (SCRUM-75), multipart with "file" and an
     * optional "text": 201 with the message. 400 for a type or size the chat does not accept.
     */
    @PostMapping(value = "/conversations/{id}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<MessageView> sendFile(@PathVariable long id, @RequestParam("file") MultipartFile file,
            @RequestParam(value = "text", required = false) String text, Authentication authentication,
            @RequestHeader(value = ChatCaller.GUEST_TOKEN_HEADER, required = false) String guestToken)
            throws IOException {
        MessageView message = chatService.sendFile(ChatCaller.of(authentication, guestToken), id,
                file.getOriginalFilename(), file.getBytes(), text);
        return ResponseEntity.status(HttpStatus.CREATED).body(message);
    }

    /**
     * GET /api/chat/attachments/{id}: the file, for the two sides of its chat only (SCRUM-75).
     * It is always sent as a download with nosniff, so a browser never runs it as a page.
     */
    @GetMapping("/attachments/{id}")
    public ResponseEntity<byte[]> file(@PathVariable long id, Authentication authentication,
            @RequestHeader(value = ChatCaller.GUEST_TOKEN_HEADER, required = false) String guestToken) {
        ChatAttachment file = chatService.openFile(ChatCaller.of(authentication, guestToken), id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(file.getContentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, downloadHeader(file.getFileName()))
                .header("X-Content-Type-Options", "nosniff")
                .body(file.getData());
    }

    /** attachment; filename="..." and, for names with letters like ğ or ş, the UTF-8 form as well. */
    static String downloadHeader(String fileName) {
        ContentDisposition.Builder builder = ContentDisposition.attachment();
        boolean ascii = StandardCharsets.US_ASCII.newEncoder().canEncode(fileName);
        return (ascii ? builder.filename(fileName) : builder.filename(fileName, StandardCharsets.UTF_8)).build()
                .toString();
    }
}
