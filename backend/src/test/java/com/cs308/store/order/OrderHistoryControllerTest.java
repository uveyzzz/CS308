package com.cs308.store.order;

import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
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
import com.cs308.store.common.PageResponse;
import com.cs308.store.config.SecurityConfig;
import com.cs308.store.user.Role;

/** SCRUM-39: who may read the order history, whose orders they get and the JSON the page reads. */
@WebMvcTest(OrderHistoryController.class)
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class OrderHistoryControllerTest {

    private static final String MINE = "/api/orders/mine";
    private static final long USER_ID = 7L;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private OrderHistoryService orderHistoryService;

    /** Logs in the same way JwtAuthenticationFilter does: the principal is the user id. */
    private static RequestPostProcessor loggedIn(Role role) {
        return authentication(new UsernamePasswordAuthenticationToken(USER_ID, null,
                List.of(new SimpleGrantedAuthority(role.authority()))));
    }

    private static PageResponse<OrderSummary> onePage() {
        OrderSummary order = new OrderSummary(5L, OrderStatus.DELIVERED, new BigDecimal("200.00"),
                Instant.parse("2026-11-18T09:00:00Z"), Instant.parse("2026-11-20T10:00:00Z"), "Tuzla, Istanbul",
                "INV-2026-000005",
                List.of(new OrderSummary.Line(9L, 10L, "Basic Tee", "M / Black", 2, new BigDecimal("100.00"),
                        new BigDecimal("200.00"), 2, List.of())));
        return new PageResponse<>(List.of(order), 0, 10, 1, 1);
    }

    @Test
    void guestMustLogIn() throws Exception {
        mockMvc.perform(get(MINE)).andExpect(status().isUnauthorized());
        verify(orderHistoryService, never()).mine(anyLong(), anyInt(), anyInt());
    }

    @Test
    void staffHaveNoOrderHistory() throws Exception {
        mockMvc.perform(get(MINE).with(loggedIn(Role.PRODUCT_MANAGER))).andExpect(status().isForbidden());
        verify(orderHistoryService, never()).mine(anyLong(), anyInt(), anyInt());
    }

    @Test
    void customerSeesTheirOrdersWithStatusAndLines() throws Exception {
        given(orderHistoryService.mine(USER_ID, 0, 10)).willReturn(onePage());

        mockMvc.perform(get(MINE).with(loggedIn(Role.CUSTOMER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(5))
                .andExpect(jsonPath("$.content[0].status").value("DELIVERED"))
                .andExpect(jsonPath("$.content[0].totalAmount").value(200.00))
                .andExpect(jsonPath("$.content[0].deliveredAt").value("2026-11-20T10:00:00Z"))
                .andExpect(jsonPath("$.content[0].invoiceNumber").value("INV-2026-000005"))
                .andExpect(jsonPath("$.content[0].items[0].productName").value("Basic Tee"))
                .andExpect(jsonPath("$.content[0].items[0].variantLabel").value("M / Black"))
                .andExpect(jsonPath("$.content[0].items[0].quantity").value(2))
                .andExpect(jsonPath("$.content[0].items[0].unitPrice").value(100.00))
                .andExpect(jsonPath("$.content[0].cardLast4").doesNotExist())
                .andExpect(jsonPath("$.content[0].paymentRef").doesNotExist())
                .andExpect(jsonPath("$.content[0].items[0].unitCost").doesNotExist())
                .andExpect(jsonPath("$.totalPages").value(1));
    }

    @Test
    void anotherUsersIdInTheQueryIsIgnored() throws Exception {
        given(orderHistoryService.mine(USER_ID, 0, 10)).willReturn(onePage());

        mockMvc.perform(get(MINE).param("userId", "99").with(loggedIn(Role.CUSTOMER)))
                .andExpect(status().isOk());

        verify(orderHistoryService).mine(USER_ID, 0, 10);
        verify(orderHistoryService, never()).mine(99L, 0, 10);
    }

    @Test
    void pageAndSizeArePassedOn() throws Exception {
        given(orderHistoryService.mine(USER_ID, 2, 5)).willReturn(new PageResponse<>(List.of(), 2, 5, 0, 0));

        mockMvc.perform(get(MINE).param("page", "2").param("size", "5").with(loggedIn(Role.CUSTOMER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(2));
    }
}
