package com.cs308.store.chat;

import static org.mockito.ArgumentMatchers.anyLong;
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

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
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

/** SCRUM-72: the support agent's queue, claiming and the customer's details. */
@WebMvcTest(SupportChatController.class)
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class SupportChatControllerTest {

    private static final ConversationView WAITING = new ConversationView(5L, ConversationStatus.WAITING,
            "Ayse Yilmaz", false, null, Instant.parse("2026-12-28T15:00:00Z"), null, null);
    private static final MessageView LAST = new MessageView(40L, 5L, MessageSender.CUSTOMER, "Ayse Yilmaz",
            "Where is my order?", Instant.parse("2026-12-28T15:00:00Z"), null);

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ChatService chatService;

    @MockitoBean
    private CustomerDetailsService customerDetailsService;

    private static RequestPostProcessor loggedIn(Role role) {
        return authentication(new UsernamePasswordAuthenticationToken(20L, null,
                List.of(new SimpleGrantedAuthority(role.authority()))));
    }

    @Test
    void theAgentSeesTheQueueWithTheNewestMessage() throws Exception {
        given(chatService.queue()).willReturn(List.of(new QueueItem(WAITING, LAST)));

        mockMvc.perform(get("/api/admin/support/chat/queue").with(loggedIn(Role.SUPPORT_AGENT)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].conversation.customerName").value("Ayse Yilmaz"))
                .andExpect(jsonPath("$[0].lastMessage.text").value("Where is my order?"));
    }

    @Test
    void claimingIsDoneAsTheLoggedInAgent() throws Exception {
        given(chatService.claim(20L, 5L)).willReturn(new ConversationView(5L, ConversationStatus.ACTIVE,
                "Ayse Yilmaz", false, "Mert Kaya", Instant.EPOCH, Instant.EPOCH, null));

        mockMvc.perform(post("/api/admin/support/chat/conversations/5/claim").with(loggedIn(Role.SUPPORT_AGENT)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.agentName").value("Mert Kaya"));
    }

    @Test
    void aChatAnotherAgentTookIs409() throws Exception {
        given(chatService.claim(20L, 5L)).willThrow(new ConflictException("Another agent already took this chat"));

        mockMvc.perform(post("/api/admin/support/chat/conversations/5/claim").with(loggedIn(Role.SUPPORT_AGENT)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Another agent already took this chat"));
    }

    @Test
    void theAgentSeesTheCustomersDetails() throws Exception {
        given(customerDetailsService.forAgent(20L, 5L)).willReturn(new CustomerDetails(
                new CustomerDetails.Profile(10L, "Ayse Yilmaz", "ayse@test.com", "Tuzla", null),
                List.of(), List.of(), List.of()));

        mockMvc.perform(get("/api/admin/support/chat/conversations/5/customer").with(loggedIn(Role.SUPPORT_AGENT)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.email").value("ayse@test.com"))
                .andExpect(jsonPath("$.profile.taxId").doesNotExist())
                .andExpect(jsonPath("$.orders").isArray());
    }

    @Test
    void aGuestsChatHasNoCustomerDetails() throws Exception {
        given(customerDetailsService.forAgent(20L, 5L))
                .willThrow(new NotFoundException("This chat is with a guest, so there are no customer details"));

        mockMvc.perform(get("/api/admin/support/chat/conversations/5/customer").with(loggedIn(Role.SUPPORT_AGENT)))
                .andExpect(status().isNotFound());
    }

    @Test
    void customersAndOtherStaffGet403() throws Exception {
        for (Role role : List.of(Role.CUSTOMER, Role.SALES_MANAGER, Role.PRODUCT_MANAGER)) {
            mockMvc.perform(get("/api/admin/support/chat/queue").with(loggedIn(role))).andExpect(status().isForbidden());
            mockMvc.perform(post("/api/admin/support/chat/conversations/5/claim").with(loggedIn(role)))
                    .andExpect(status().isForbidden());
        }
        mockMvc.perform(get("/api/admin/support/chat/queue")).andExpect(status().isUnauthorized());
        verify(chatService, never()).claim(anyLong(), anyLong());
    }
}
