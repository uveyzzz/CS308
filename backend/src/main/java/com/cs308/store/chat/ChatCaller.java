package com.cs308.store.chat;

import java.util.Optional;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;

import com.cs308.store.user.Role;

/**
 * Who is using the chat: a logged-in user (customer or staff) or a guest. A guest is known only
 * by the token of their chat, which may be missing before they start one.
 *
 * @param userId     null for a guest
 * @param role       null for a guest
 * @param guestToken the X-Chat-Token header; ignored for logged-in users
 */
public record ChatCaller(Long userId, Role role, String guestToken) {

    public static final String GUEST_TOKEN_HEADER = "X-Chat-Token";

    public static ChatCaller user(long userId, Role role) {
        return new ChatCaller(userId, role, null);
    }

    public static ChatCaller guest(String guestToken) {
        return new ChatCaller(null, null, guestToken);
    }

    /**
     * The caller of a request: the logged-in user that JwtAuthenticationFilter put in the
     * security context, otherwise a guest with the given token.
     */
    public static ChatCaller of(Authentication authentication, String guestToken) {
        if (authentication != null && authentication.getPrincipal() instanceof Long userId) {
            Optional<Role> role = authentication.getAuthorities().stream()
                    .map(GrantedAuthority::getAuthority)
                    .filter(authority -> authority.startsWith("ROLE_"))
                    .map(authority -> Role.valueOf(authority.substring("ROLE_".length())))
                    .findFirst();
            if (role.isPresent()) {
                return user(userId, role.get());
            }
        }
        return guest(guestToken);
    }

    public boolean isGuest() {
        return userId == null;
    }

    public boolean isCustomer() {
        return role == Role.CUSTOMER;
    }

    public boolean isAgent() {
        return role == Role.SUPPORT_AGENT;
    }
}
