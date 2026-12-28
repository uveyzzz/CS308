package com.cs308.store.chat;

import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;

import com.cs308.store.auth.JwtService;

/**
 * Decides who may follow what over the WebSocket (docs/LIVE_CHAT.md).
 *
 * CONNECT: the caller is read from the frame's headers, the same ones as for REST
 * (Authorization: Bearer for customers and agents, X-Chat-Token for guests), and kept for the
 * connection. SUBSCRIBE: a chat's topic needs the right to read that chat; the queue needs a
 * support agent. SEND is refused: messages go through REST, where they are checked and saved.
 * A refusal closes the connection with a STOMP ERROR frame.
 */
@Component
public class ChatSocketInterceptor implements ChannelInterceptor {

    static final String CALLER_ATTRIBUTE = "chatCaller";
    private static final String BEARER_PREFIX = "Bearer ";
    private static final Pattern CHAT_TOPIC = Pattern.compile(Pattern.quote(ChatBroadcaster.CHAT_TOPIC_PREFIX) + "(\\d+)");

    private final JwtService jwtService;
    private final ChatService chatService;

    public ChatSocketInterceptor(JwtService jwtService, ChatService chatService) {
        this.jwtService = jwtService;
        this.chatService = chatService;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) {
            return message;
        }
        switch (accessor.getCommand()) {
            case CONNECT -> sessionAttributes(accessor).put(CALLER_ATTRIBUTE, callerOf(accessor));
            case SUBSCRIBE -> checkSubscription(message, caller(accessor), accessor.getDestination());
            case SEND -> throw new MessagingException(message,
                    "Send chat messages with POST /api/chat/conversations/{id}/messages");
            default -> {
                // DISCONNECT, UNSUBSCRIBE, heartbeats: nothing to check.
            }
        }
        return message;
    }

    private ChatCaller callerOf(StompHeaderAccessor accessor) {
        String authorization = accessor.getFirstNativeHeader("Authorization");
        if (authorization != null && authorization.startsWith(BEARER_PREFIX)) {
            return jwtService.readClaims(authorization.substring(BEARER_PREFIX.length()))
                    .map(claims -> ChatCaller.user(claims.userId(), claims.role()))
                    .orElseGet(() -> ChatCaller.guest(null));
        }
        return ChatCaller.guest(accessor.getFirstNativeHeader(ChatCaller.GUEST_TOKEN_HEADER));
    }

    private void checkSubscription(Message<?> message, ChatCaller caller, String destination) {
        if (destination == null) {
            throw new MessagingException(message, "Subscribe to a chat or to the queue");
        }
        if (ChatBroadcaster.QUEUE_TOPIC.equals(destination)) {
            if (!caller.isAgent()) {
                throw new MessagingException(message, "Only support agents can follow the queue");
            }
            return;
        }
        Matcher chat = CHAT_TOPIC.matcher(destination);
        if (chat.matches() && chatService.canWatch(caller, Long.parseLong(chat.group(1)))) {
            return;
        }
        throw new MessagingException(message, "You cannot follow this chat");
    }

    private static ChatCaller caller(StompHeaderAccessor accessor) {
        Object caller = sessionAttributes(accessor).get(CALLER_ATTRIBUTE);
        return caller instanceof ChatCaller chatCaller ? chatCaller : ChatCaller.guest(null);
    }

    private static Map<String, Object> sessionAttributes(StompHeaderAccessor accessor) {
        Map<String, Object> attributes = accessor.getSessionAttributes();
        if (attributes == null) {
            throw new IllegalStateException("A STOMP frame without a WebSocket session");
        }
        return attributes;
    }
}
