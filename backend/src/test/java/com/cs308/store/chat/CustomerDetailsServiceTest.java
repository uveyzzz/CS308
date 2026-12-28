package com.cs308.store.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.cs308.store.cart.CartService;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.common.PageResponse;
import com.cs308.store.order.OrderHistoryService;
import com.cs308.store.user.Role;
import com.cs308.store.user.User;
import com.cs308.store.user.UserRepository;
import com.cs308.store.wishlist.WishlistService;

/** SCRUM-72: the customer details next to a chat. */
class CustomerDetailsServiceTest {

    private static final ChatCaller AGENT = ChatCaller.user(20L, Role.SUPPORT_AGENT);

    private ChatService chatService;
    private UserRepository users;
    private CartService cartService;
    private OrderHistoryService orderHistoryService;
    private WishlistService wishlistService;
    private CustomerDetailsService service;

    @BeforeEach
    void setUp() {
        chatService = mock(ChatService.class);
        users = mock(UserRepository.class);
        cartService = mock(CartService.class);
        orderHistoryService = mock(OrderHistoryService.class);
        wishlistService = mock(WishlistService.class);
        service = new CustomerDetailsService(chatService, users, cartService, orderHistoryService, wishlistService);
    }

    @Test
    void theAgentGetsTheProfileCartOrdersAndWishlistOfTheChatsCustomer() {
        given(chatService.readable(AGENT, 5L)).willReturn(ChatConversation.forCustomer(10L, Instant.now()));
        User customer = new User("Ayse Yilmaz", "ayse@test.com", "hash", Role.CUSTOMER, "Tuzla");
        ReflectionTestUtils.setField(customer, "id", 10L);
        customer.setTaxId("12345678901");
        given(users.findById(10L)).willReturn(Optional.of(customer));
        given(cartService.get(10L)).willReturn(List.of());
        given(orderHistoryService.mine(10L, 0, CustomerDetailsService.ORDERS_SHOWN))
                .willReturn(new PageResponse<>(List.of(), 0, 20, 0, 0));
        given(wishlistService.get(10L)).willReturn(List.of());

        CustomerDetails details = service.forAgent(20L, 5L);

        assertThat(details.profile()).isEqualTo(
                new CustomerDetails.Profile(10L, "Ayse Yilmaz", "ayse@test.com", "Tuzla", null));
        verify(cartService).get(10L);
        verify(orderHistoryService).mine(10L, 0, 20);
        verify(wishlistService).get(10L);
    }

    @Test
    void aGuestHasNoDetails() {
        given(chatService.readable(AGENT, 5L)).willReturn(ChatConversation.forGuest("Zeynep", "hash", Instant.now()));

        assertThatThrownBy(() -> service.forAgent(20L, 5L)).isInstanceOf(NotFoundException.class)
                .hasMessage("This chat is with a guest, so there are no customer details");
        verify(cartService, never()).get(anyLong());
    }

    @Test
    void anAgentWhoMayNotReadTheChatSeesNothing() {
        given(chatService.readable(AGENT, 5L)).willThrow(new NotFoundException("Chat not found"));

        assertThatThrownBy(() -> service.forAgent(20L, 5L)).isInstanceOf(NotFoundException.class);
        verify(users, never()).findById(anyLong());
    }
}
