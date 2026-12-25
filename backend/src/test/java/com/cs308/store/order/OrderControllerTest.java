package com.cs308.store.order;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.cs308.store.auth.JwtService;
import com.cs308.store.common.ConflictException;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.config.SecurityConfig;
import com.cs308.store.payment.PaymentDeclinedException;
import com.cs308.store.user.Role;

@WebMvcTest(OrderController.class)
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class OrderControllerTest {

    private static final long USER_ID = 7L;
    private static final String VALID_BODY = """
            {"items": [{"variantId": 10, "quantity": 2}],
             "shippingAddress": "Tuzla, Istanbul", "billingAddress": "Tuzla, Istanbul",
             "cardNumber": "4111111111111111", "taxId": "12345678901"}
            """;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private OrderService orderService;

    /** Logs in the same way JwtAuthenticationFilter does: the principal is the user id. */
    private static RequestPostProcessor loggedIn(Role role) {
        return authentication(new UsernamePasswordAuthenticationToken(USER_ID, null,
                List.of(new SimpleGrantedAuthority(role.authority()))));
    }

    private ResultActions placeOrder(RequestPostProcessor login, String body) throws Exception {
        var request = post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(body);
        return mockMvc.perform(login == null ? request : request.with(login));
    }

    @Test
    void guestMustLogInBeforeOrdering() throws Exception {
        placeOrder(null, VALID_BODY).andExpect(status().isUnauthorized());
        verify(orderService, never()).place(anyLong(), any());
    }

    @Test
    void staffCannotPlaceOrders() throws Exception {
        placeOrder(loggedIn(Role.SALES_MANAGER), VALID_BODY).andExpect(status().isForbidden());
        verify(orderService, never()).place(anyLong(), any());
    }

    @Test
    void customerPlacesAnOrderForThemselves() throws Exception {
        given(orderService.place(eq(USER_ID), any())).willReturn(new OrderResponse(1L, OrderStatus.PROCESSING,
                new BigDecimal("159.80"), "1111", Instant.now(), List.of(), 5L, "INV-2026-000001"));

        placeOrder(loggedIn(Role.CUSTOMER), VALID_BODY)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PROCESSING"))
                .andExpect(jsonPath("$.cardLast4").value("1111"))
                .andExpect(jsonPath("$.invoiceNumber").value("INV-2026-000001"));
    }

    @Test
    void emptyCartIsRejected() throws Exception {
        placeOrder(loggedIn(Role.CUSTOMER), """
                {"items": [], "shippingAddress": "Tuzla", "billingAddress": "Tuzla",
                 "cardNumber": "4111111111111111", "taxId": "12345678901"}
                """)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.items").exists());
        verify(orderService, never()).place(anyLong(), any());
    }

    @Test
    void invalidCardNumberIsRejectedWithoutEchoingIt() throws Exception {
        placeOrder(loggedIn(Role.CUSTOMER), """
                {"items": [{"variantId": 10, "quantity": 1}], "shippingAddress": "Tuzla",
                 "billingAddress": "Tuzla", "cardNumber": "4111-abc", "taxId": "12345678901"}
                """)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.cardNumber").value("Card number must be 13 to 19 digits"));
    }

    @Test
    void zeroQuantityIsRejected() throws Exception {
        placeOrder(loggedIn(Role.CUSTOMER), """
                {"items": [{"variantId": 10, "quantity": 0}], "shippingAddress": "Tuzla",
                 "billingAddress": "Tuzla", "cardNumber": "4111111111111111", "taxId": "12345678901"}
                """)
                .andExpect(status().isBadRequest());
    }

    @Test
    void outOfStockBecomesA409() throws Exception {
        given(orderService.place(eq(USER_ID), any())).willThrow(new ConflictException("Not enough stock"));

        placeOrder(loggedIn(Role.CUSTOMER), VALID_BODY).andExpect(status().isConflict());
    }

    @Test
    void declinedPaymentBecomesA402WithTheBanksReason() throws Exception {
        given(orderService.place(eq(USER_ID), any())).willThrow(new PaymentDeclinedException("Insufficient funds"));

        placeOrder(loggedIn(Role.CUSTOMER), VALID_BODY)
                .andExpect(status().isPaymentRequired())
                .andExpect(jsonPath("$.status").value(402))
                .andExpect(jsonPath("$.message").value("Insufficient funds"));
    }

    /** SCRUM-59: no invoice without a tax ID. */
    @Test
    void missingTaxIdIsRejected() throws Exception {
        placeOrder(loggedIn(Role.CUSTOMER), """
                {"items": [{"variantId": 10, "quantity": 1}], "shippingAddress": "Tuzla",
                 "billingAddress": "Tuzla", "cardNumber": "4111111111111111"}
                """)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.taxId").value("Tax ID is required"));
        verify(orderService, never()).place(anyLong(), any());
    }

    @Test
    void taxIdMustBe10Or11Digits() throws Exception {
        placeOrder(loggedIn(Role.CUSTOMER), """
                {"items": [{"variantId": 10, "quantity": 1}], "shippingAddress": "Tuzla",
                 "billingAddress": "Tuzla", "cardNumber": "4111111111111111", "taxId": "12ab"}
                """)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.taxId").value("Tax ID must be 10 or 11 digits"));
        verify(orderService, never()).place(anyLong(), any());
    }

    /** SCRUM-61: the user id comes from the token, the order id from the path. */
    @Test
    void customerCancelsTheirOwnOrder() throws Exception {
        given(orderService.cancel(USER_ID, 5L)).willReturn(new OrderStatusResponse(5L, OrderStatus.CANCELLED, null));

        mockMvc.perform(post("/api/orders/5/cancel").with(loggedIn(Role.CUSTOMER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(5))
                .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    void cancellingAnOrderInTransitBecomesA409() throws Exception {
        given(orderService.cancel(USER_ID, 5L)).willThrow(new ConflictException("This order is already on its way"));

        mockMvc.perform(post("/api/orders/5/cancel").with(loggedIn(Role.CUSTOMER)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("This order is already on its way"));
    }

    @Test
    void cancellingAnUnknownOrderBecomesA404() throws Exception {
        given(orderService.cancel(USER_ID, 99L)).willThrow(new NotFoundException("Order not found"));

        mockMvc.perform(post("/api/orders/99/cancel").with(loggedIn(Role.CUSTOMER)))
                .andExpect(status().isNotFound());
    }

    @Test
    void guestCannotCancelOrders() throws Exception {
        mockMvc.perform(post("/api/orders/5/cancel")).andExpect(status().isUnauthorized());
        verify(orderService, never()).cancel(anyLong(), anyLong());
    }

    @Test
    void staffCannotCancelOrders() throws Exception {
        mockMvc.perform(post("/api/orders/5/cancel").with(loggedIn(Role.PRODUCT_MANAGER)))
                .andExpect(status().isForbidden());
        verify(orderService, never()).cancel(anyLong(), anyLong());
    }
}
