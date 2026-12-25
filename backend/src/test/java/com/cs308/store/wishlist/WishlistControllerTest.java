package com.cs308.store.wishlist;

import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.cs308.store.auth.JwtService;
import com.cs308.store.catalog.ProductSummary;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.config.SecurityConfig;
import com.cs308.store.user.Role;

@WebMvcTest(WishlistController.class)
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class WishlistControllerTest {

    private static final long USER_ID = 7L;
    private static final ProductSummary SHIRT = new ProductSummary(5L, "linen-shirt", "Linen Shirt",
            new BigDecimal("50.00"), new BigDecimal("40.00"), new BigDecimal("4.50"), 2, 10, 9, "/shirt.jpg");

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private WishlistService wishlistService;

    /** Logs in the same way JwtAuthenticationFilter does: the principal is the user id. */
    private static RequestPostProcessor loggedIn(Role role) {
        return authentication(new UsernamePasswordAuthenticationToken(USER_ID, null,
                List.of(new SimpleGrantedAuthority(role.authority()))));
    }

    private static RequestPostProcessor customer() {
        return loggedIn(Role.CUSTOMER);
    }

    @Test
    void guestsHaveNoWishlist() throws Exception {
        mockMvc.perform(get("/api/wishlist")).andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/wishlist/5")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/wishlist/5")).andExpect(status().isUnauthorized());
        verifyNoInteractions(wishlistService);
    }

    @ParameterizedTest
    @EnumSource(value = Role.class, names = "CUSTOMER", mode = EnumSource.Mode.EXCLUDE)
    void staffHaveNoWishlist(Role role) throws Exception {
        mockMvc.perform(get("/api/wishlist").with(loggedIn(role))).andExpect(status().isForbidden());
        mockMvc.perform(put("/api/wishlist/5").with(loggedIn(role))).andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/wishlist/5").with(loggedIn(role))).andExpect(status().isForbidden());
        verifyNoInteractions(wishlistService);
    }

    @Test
    void returnsTheWishlistOfTheUserInTheToken() throws Exception {
        given(wishlistService.get(USER_ID)).willReturn(List.of(SHIRT));

        mockMvc.perform(get("/api/wishlist").with(customer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(5))
                .andExpect(jsonPath("$[0].slug").value("linen-shirt"))
                .andExpect(jsonPath("$[0].discountedPrice").value(40.00))
                .andExpect(jsonPath("$[0].stock").value(9));
    }

    @Test
    void addsAProductForTheUserInTheToken() throws Exception {
        mockMvc.perform(put("/api/wishlist/5").with(customer())).andExpect(status().isNoContent());

        verify(wishlistService).add(USER_ID, 5L);
    }

    @Test
    void anUnknownProductIsA404() throws Exception {
        willThrow(new NotFoundException("Product not found")).given(wishlistService).add(USER_ID, 99L);

        mockMvc.perform(put("/api/wishlist/99").with(customer()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Product not found"));
    }

    @Test
    void removesAProductForTheUserInTheToken() throws Exception {
        mockMvc.perform(delete("/api/wishlist/5").with(customer())).andExpect(status().isNoContent());

        verify(wishlistService).remove(USER_ID, 5L);
    }
}
