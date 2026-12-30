package com.cs308.store.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;

import com.cs308.store.auth.JwtService;
import com.cs308.store.auth.TokenClaims;
import com.cs308.store.user.Role;

/** SCRUM-72: who may follow a chat or the queue over the WebSocket. */
class ChatSocketInterceptorTest {

    private JwtService jwtService;
    private ChatService chatService;
    private ChatSocketInterceptor interceptor;
    private Map<String, Object> session;

    @BeforeEach
    void setUp() {
        jwtService = mock(JwtService.class);
        chatService = mock(ChatService.class);
        interceptor = new ChatSocketInterceptor(jwtService, chatService);
        session = new HashMap<>();
        given(jwtService.readClaims("agent-jwt")).willReturn(Optional.of(new TokenClaims(20L, Role.SUPPORT_AGENT)));
        given(jwtService.readClaims("customer-jwt")).willReturn(Optional.of(new TokenClaims(10L, Role.CUSTOMER)));
        given(jwtService.readClaims("expired")).willReturn(Optional.empty());
    }

    private Message<byte[]> frame(StompCommand command, String header, String value, String destination) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(command);
        accessor.setSessionAttributes(session);
        if (header != null) {
            accessor.addNativeHeader(header, value);
        }
        if (destination != null) {
            accessor.setDestination(destination);
        }
        accessor.setLeaveMutable(true);
        return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
    }

    private void connect(String header, String value) {
        interceptor.preSend(frame(StompCommand.CONNECT, header, value, null), null);
    }

    private Message<?> subscribe(String destination) {
        return interceptor.preSend(frame(StompCommand.SUBSCRIBE, null, null, destination), null);
    }

    @Test
    void connectRemembersWhoIsOnTheOtherEnd() {
        connect("Authorization", "Bearer agent-jwt");
        assertThat(session.get(ChatSocketInterceptor.CALLER_ATTRIBUTE)).isEqualTo(ChatCaller.user(20L, Role.SUPPORT_AGENT));

        connect("X-Chat-Token", "guest-secret");
        assertThat(session.get(ChatSocketInterceptor.CALLER_ATTRIBUTE)).isEqualTo(ChatCaller.guest("guest-secret"));

        connect("Authorization", "Bearer expired");
        assertThat(session.get(ChatSocketInterceptor.CALLER_ATTRIBUTE)).isEqualTo(ChatCaller.guest(null));
    }

    @Test
    void onlyAgentsFollowTheQueue() {
        connect("Authorization", "Bearer agent-jwt");
        assertThat(subscribe(ChatBroadcaster.QUEUE_TOPIC)).isNotNull();

        connect("Authorization", "Bearer customer-jwt");
        assertThatThrownBy(() -> subscribe(ChatBroadcaster.QUEUE_TOPIC)).isInstanceOf(MessagingException.class);
    }

    @Test
    void aChatIsFollowedOnlyByThoseWhoMayReadIt() {
        connect("X-Chat-Token", "guest-secret");
        given(chatService.canWatch(ChatCaller.guest("guest-secret"), 5L)).willReturn(true);
        given(chatService.canWatch(ChatCaller.guest("guest-secret"), 6L)).willReturn(false);

        assertThat(subscribe("/topic/chat/5")).isNotNull();
        assertThatThrownBy(() -> subscribe("/topic/chat/6")).isInstanceOf(MessagingException.class);
    }

    @Test
    void otherTopicsAndSendingAreRefused() {
        connect("Authorization", "Bearer agent-jwt");

        assertThatThrownBy(() -> subscribe("/topic/anything")).isInstanceOf(MessagingException.class);
        assertThatThrownBy(() -> subscribe("/topic/chat/5/../6")).isInstanceOf(MessagingException.class);
        assertThatThrownBy(() -> interceptor.preSend(frame(StompCommand.SEND, null, null, "/app/chat"), null))
                .isInstanceOf(MessagingException.class);
        verify(chatService, never()).canWatch(any(), anyLong());
    }

    @Test
    void aSubscriptionWithoutConnectingCountsAsAnUnknownGuest() {
        assertThatThrownBy(() -> subscribe(ChatBroadcaster.QUEUE_TOPIC)).isInstanceOf(MessagingException.class);
    }
}
