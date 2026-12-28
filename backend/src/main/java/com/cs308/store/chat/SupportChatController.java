package com.cs308.store.chat;

import java.util.List;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The support agent's side of the chat (requirement 13, docs/LIVE_CHAT.md): the queue, claiming a
 * chat and the customer's details. Reading and writing messages uses /api/chat like the customer.
 * /api/admin/support/** is also limited to SUPPORT_AGENT in SecurityConfig.
 */
@RestController
@RequestMapping("/api/admin/support/chat")
@PreAuthorize("hasRole('SUPPORT_AGENT')")
public class SupportChatController {

    private final ChatService chatService;
    private final CustomerDetailsService customerDetailsService;

    public SupportChatController(ChatService chatService, CustomerDetailsService customerDetailsService) {
        this.chatService = chatService;
        this.customerDetailsService = customerDetailsService;
    }

    /** Waiting chats, oldest first. */
    @GetMapping("/queue")
    public List<QueueItem> queue() {
        return chatService.queue();
    }

    /** The chats this agent is answering. */
    @GetMapping("/mine")
    public List<QueueItem> mine(@AuthenticationPrincipal Long agentId) {
        return chatService.mine(agentId);
    }

    /** 200 with the chat, or 409 if another agent took it first or it is closed. */
    @PostMapping("/conversations/{id}/claim")
    public ConversationView claim(@AuthenticationPrincipal Long agentId, @PathVariable long id) {
        return chatService.claim(agentId, id);
    }

    /** The customer's profile, cart, orders and wishlist; 404 for a guest. */
    @GetMapping("/conversations/{id}/customer")
    public CustomerDetails customer(@AuthenticationPrincipal Long agentId, @PathVariable long id) {
        return customerDetailsService.forAgent(agentId, id);
    }
}
