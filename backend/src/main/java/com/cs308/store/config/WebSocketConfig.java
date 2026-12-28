package com.cs308.store.config;

import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

import com.cs308.store.chat.ChatSocketInterceptor;

/**
 * STOMP over WebSocket for the live chat (requirement 13, docs/LIVE_CHAT.md). Clients connect to
 * /ws and subscribe to /topic/... destinations; the in-memory broker is enough for one server.
 * Who may subscribe to what is checked by {@link ChatSocketInterceptor}.
 */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    @Value("${app.cors.allowed-origins}")
    private List<String> allowedOrigins;

    private final ChatSocketInterceptor chatSocketInterceptor;

    public WebSocketConfig(ChatSocketInterceptor chatSocketInterceptor) {
        this.chatSocketInterceptor = chatSocketInterceptor;
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // The same origins as the REST API; a page from anywhere else cannot open the socket.
        registry.addEndpoint("/ws").setAllowedOrigins(allowedOrigins.toArray(String[]::new));
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic");
        // No @MessageMapping methods: clients only subscribe. SEND frames are refused by the interceptor.
        registry.setApplicationDestinationPrefixes("/app");
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(chatSocketInterceptor);
    }
}
