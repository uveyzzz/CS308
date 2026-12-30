package com.cs308.store.chat;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.cs308.store.auth.JwtService;
import com.cs308.store.common.ConflictException;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.config.SecurityConfig;
import com.cs308.store.user.Role;

/** SCRUM-72: the customer and guest side of the chat over HTTP. */
@WebMvcTest(ChatController.class)
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class ChatControllerTest {

    private static final ConversationView WAITING = new ConversationView(5L, ConversationStatus.WAITING, "Zeynep",
            true, null, Instant.parse("2026-12-28T15:00:00Z"), null, null);
    private static final MessageView FIRST = new MessageView(40L, 5L, MessageSender.CUSTOMER, "Zeynep",
            "Do you ship to Izmir?", Instant.parse("2026-12-28T15:00:00Z"));

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ChatService chatService;

    private static RequestPostProcessor loggedIn(long userId, Role role) {
        return authentication(new UsernamePasswordAuthenticationToken(userId, null,
                List.of(new SimpleGrantedAuthority(role.authority()))));
    }

    @Test
    void aGuestStartsAChatWithoutLoggingIn() throws Exception {
        given(chatService.start(ChatCaller.guest(null), "Zeynep", "Do you ship to Izmir?"))
                .willReturn(new StartChatResponse(WAITING, List.of(FIRST), "secret-token"));

        mockMvc.perform(post("/api/chat/conversations").contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Zeynep\",\"text\":\"Do you ship to Izmir?\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.guestToken").value("secret-token"))
                .andExpect(jsonPath("$.conversation.status").value("WAITING"))
                .andExpect(jsonPath("$.conversation.guest").value(true))
                .andExpect(jsonPath("$.messages[0].sender").value("CUSTOMER"))
                .andExpect(jsonPath("$.messages[0].text").value("Do you ship to Izmir?"));
    }

    @Test
    void aLoggedInCustomerIsTheCallerNotAGuest() throws Exception {
        given(chatService.start(ChatCaller.user(10L, Role.CUSTOMER), null, "Where is my order?"))
                .willReturn(new StartChatResponse(WAITING, List.of(FIRST), null));

        mockMvc.perform(post("/api/chat/conversations").contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"Where is my order?\"}").with(loggedIn(10L, Role.CUSTOMER)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.guestToken").doesNotExist());
    }

    @Test
    void anEmptyOrTooLongMessageIs400() throws Exception {
        mockMvc.perform(post("/api/chat/conversations").contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Zeynep\",\"text\":\"  \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.text").value("Write a message"));
        mockMvc.perform(post("/api/chat/conversations/5/messages").contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"" + "a".repeat(2001) + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.text").value("Keep the message under 2000 characters"));
        verify(chatService, never()).send(any(), anyLong(), anyString());
    }

    @Test
    void theGuestTokenHeaderOpensTheGuestsChat() throws Exception {
        given(chatService.get(ChatCaller.guest("secret-token"), 5L)).willReturn(new ChatThread(WAITING, List.of(FIRST)));

        mockMvc.perform(get("/api/chat/conversations/5").header("X-Chat-Token", "secret-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conversation.id").value(5))
                .andExpect(jsonPath("$.messages[0].id").value(40));
    }

    @Test
    void aChatTheCallerMayNotSeeIs404() throws Exception {
        given(chatService.get(ChatCaller.guest(null), 5L)).willThrow(new NotFoundException("Chat not found"));

        mockMvc.perform(get("/api/chat/conversations/5"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Chat not found"));
    }

    @Test
    void sendingAMessageIs201AndAClosedChatIs409() throws Exception {
        given(chatService.send(ChatCaller.user(20L, Role.SUPPORT_AGENT), 5L, "Yes, we do."))
                .willReturn(new MessageView(41L, 5L, MessageSender.AGENT, "Mert Kaya", "Yes, we do.", Instant.EPOCH));
        given(chatService.send(eq(ChatCaller.guest("secret-token")), eq(5L), anyString()))
                .willThrow(new ConflictException("This chat is closed"));

        mockMvc.perform(post("/api/chat/conversations/5/messages").contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"Yes, we do.\"}").with(loggedIn(20L, Role.SUPPORT_AGENT)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sender").value("AGENT"))
                .andExpect(jsonPath("$.senderName").value("Mert Kaya"));
        mockMvc.perform(post("/api/chat/conversations/5/messages").contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"Hello?\"}").header("X-Chat-Token", "secret-token"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("This chat is closed"));
    }

    @Test
    void aCustomerWithoutAnOpenChatGets204() throws Exception {
        given(chatService.current(ChatCaller.user(10L, Role.CUSTOMER))).willReturn(Optional.empty());

        mockMvc.perform(get("/api/chat/conversations/current").with(loggedIn(10L, Role.CUSTOMER)))
                .andExpect(status().isNoContent());
    }

    @Test
    void closingReturnsTheClosedChat() throws Exception {
        ConversationView closed = new ConversationView(5L, ConversationStatus.CLOSED, "Zeynep", true, null,
                Instant.EPOCH, null, Instant.EPOCH);
        given(chatService.close(ChatCaller.guest("secret-token"), 5L)).willReturn(closed);

        mockMvc.perform(post("/api/chat/conversations/5/close").header("X-Chat-Token", "secret-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLOSED"));
    }
}
