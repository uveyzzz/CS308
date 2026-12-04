package com.cs308.store.order;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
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
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.cs308.store.auth.JwtService;
import com.cs308.store.common.ConflictException;
import com.cs308.store.common.PageResponse;
import com.cs308.store.config.SecurityConfig;
import com.cs308.store.user.Role;

/** SCRUM-40: who may use the delivery endpoints and the JSON the admin page reads. */
@WebMvcTest(DeliveryController.class)
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class DeliveryControllerTest {

    private static final String LIST = "/api/admin/products/deliveries";
    private static final String STATUS = "/api/admin/products/orders/5/status";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private DeliveryService deliveryService;

    private static RequestPostProcessor loggedIn(Role role) {
        return authentication(new UsernamePasswordAuthenticationToken(2L, null,
                List.of(new SimpleGrantedAuthority(role.authority()))));
    }

    @Test
    void productManagerSeesTheDeliveryList() throws Exception {
        DeliveryRow row = new DeliveryRow(10L, 5L, 7L, 3L, "Basic Tee", "M / Black", 2, new BigDecimal("500.00"),
                "Tuzla, Istanbul", OrderStatus.PROCESSING, Instant.now());
        given(deliveryService.deliveries(false, 0, 20)).willReturn(new PageResponse<>(List.of(row), 0, 20, 1, 1));

        mockMvc.perform(get(LIST).param("completed", "false").with(loggedIn(Role.PRODUCT_MANAGER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].deliveryId").value(10))
                .andExpect(jsonPath("$.content[0].customerId").value(7))
                .andExpect(jsonPath("$.content[0].productId").value(3))
                .andExpect(jsonPath("$.content[0].quantity").value(2))
                .andExpect(jsonPath("$.content[0].totalPrice").value(500.00))
                .andExpect(jsonPath("$.content[0].deliveryAddress").value("Tuzla, Istanbul"))
                .andExpect(jsonPath("$.content[0].status").value("PROCESSING"))
                .andExpect(jsonPath("$.content[0].completed").value(false));
    }

    @Test
    void productManagerMovesAnOrderForward() throws Exception {
        Order order = new Order(7L, new BigDecimal("200.00"), "Tuzla, Istanbul", "Tuzla, Istanbul", "4242", "PAY-1");
        ReflectionTestUtils.setField(order, "id", 5L);
        order.advanceTo(OrderStatus.IN_TRANSIT);
        given(deliveryService.changeStatus(5L, OrderStatus.IN_TRANSIT)).willReturn(order);

        mockMvc.perform(patch(STATUS).with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"IN_TRANSIT\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(5))
                .andExpect(jsonPath("$.status").value("IN_TRANSIT"));
    }

    @Test
    void invalidStatusChangeReturns409() throws Exception {
        given(deliveryService.changeStatus(5L, OrderStatus.DELIVERED))
                .willThrow(new ConflictException("An order in PROCESSING cannot move to DELIVERED"));

        mockMvc.perform(patch(STATUS).with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"DELIVERED\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("An order in PROCESSING cannot move to DELIVERED"));
    }

    @Test
    void missingStatusIsABadRequest() throws Exception {
        mockMvc.perform(patch(STATUS).with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        verify(deliveryService, never()).changeStatus(anyLong(), any());
    }

    @Test
    void customersAndOtherStaffGet403() throws Exception {
        for (Role role : List.of(Role.CUSTOMER, Role.SALES_MANAGER, Role.SUPPORT_AGENT)) {
            mockMvc.perform(get(LIST).with(loggedIn(role))).andExpect(status().isForbidden());
            mockMvc.perform(patch(STATUS).with(loggedIn(role))
                    .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"IN_TRANSIT\"}"))
                    .andExpect(status().isForbidden());
        }
        verify(deliveryService, never()).changeStatus(anyLong(), any());
    }

    @Test
    void guestGets401() throws Exception {
        mockMvc.perform(get(LIST)).andExpect(status().isUnauthorized());
    }
}
