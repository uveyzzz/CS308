package com.cs308.store.chat;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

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
}
