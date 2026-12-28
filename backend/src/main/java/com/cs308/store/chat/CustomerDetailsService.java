package com.cs308.store.chat;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.cart.CartService;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.order.OrderHistoryService;
import com.cs308.store.user.Role;
import com.cs308.store.user.User;
import com.cs308.store.user.UserRepository;
import com.cs308.store.wishlist.WishlistService;

/** The customer details an agent sees next to a chat (requirement 13, SCRUM-72). */
@Service
public class CustomerDetailsService {

    /** The orders shown to the agent: the latest ones are what customers ask about. */
    static final int ORDERS_SHOWN = 20;

    private final ChatService chatService;
    private final UserRepository users;
    private final CartService cartService;
    private final OrderHistoryService orderHistoryService;
    private final WishlistService wishlistService;

    public CustomerDetailsService(ChatService chatService, UserRepository users, CartService cartService,
            OrderHistoryService orderHistoryService, WishlistService wishlistService) {
        this.chatService = chatService;
        this.users = users;
        this.cartService = cartService;
        this.orderHistoryService = orderHistoryService;
        this.wishlistService = wishlistService;
    }

    /**
     * The details of the chat's customer, for an agent who may read the chat (any agent while it
     * waits, then only the one who claimed it). A guest has no details: 404.
     */
    @Transactional(readOnly = true)
    public CustomerDetails forAgent(long agentId, long conversationId) {
        ChatConversation conversation = chatService.readable(ChatCaller.user(agentId, Role.SUPPORT_AGENT),
                conversationId);
        if (conversation.isGuest()) {
            throw new NotFoundException("This chat is with a guest, so there are no customer details");
        }
        long customerId = conversation.getCustomerId();
        User customer = users.findById(customerId).orElseThrow(() -> new NotFoundException("Customer not found"));
        return new CustomerDetails(
                new CustomerDetails.Profile(customer.getId(), customer.getFullName(), customer.getEmail(),
                        customer.getHomeAddress(), customer.getBillingAddress()),
                cartService.get(customerId),
                orderHistoryService.mine(customerId, 0, ORDERS_SHOWN).content(),
                wishlistService.get(customerId));
    }
}
