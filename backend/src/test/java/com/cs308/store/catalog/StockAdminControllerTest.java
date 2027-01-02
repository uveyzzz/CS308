package com.cs308.store.catalog;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.cs308.store.auth.JwtService;
import com.cs308.store.common.ConflictException;
import com.cs308.store.config.SecurityConfig;
import com.cs308.store.user.Role;

/** SCRUM-70: who may see and set the stock, and the JSON the stock page sends and reads. */
@WebMvcTest(StockAdminController.class)
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class StockAdminControllerTest {

    private static final String LIST = "/api/admin/products/stock";
    private static final String CHANGE = "/api/admin/products/variants/7/stock";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private StockAdminService service;

    private static RequestPostProcessor loggedIn(Role role) {
        return authentication(new UsernamePasswordAuthenticationToken(2L, null,
                List.of(new SimpleGrantedAuthority(role.authority()))));
    }

    @Test
    void productManagerSeesEveryVariantWithItsStock() throws Exception {
        given(service.stock()).willReturn(List.of(new StockRow(5L, "Basic Tee", true, 7L, "M", "Black", "P5-M-BLACK", 3)));

        mockMvc.perform(get(LIST).with(loggedIn(Role.PRODUCT_MANAGER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].productName").value("Basic Tee"))
                .andExpect(jsonPath("$[0].productActive").value(true))
                .andExpect(jsonPath("$[0].variantId").value(7))
                .andExpect(jsonPath("$[0].sku").value("P5-M-BLACK"))
                .andExpect(jsonPath("$[0].stock").value(3));
    }

    @Test
    void productManagerSetsTheStock() throws Exception {
        given(service.changeStock(eq(7L), any())).willReturn(new StockChangeResponse(7L, 20));

        mockMvc.perform(patch(CHANGE).with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"stock\": 20, \"expectedStock\": 3}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.variantId").value(7))
                .andExpect(jsonPath("$.stock").value(20));
        verify(service).changeStock(7L, new StockChangeRequest(20, 3));
    }

    @Test
    void aNegativeStockIsRefusedUnderItsField() throws Exception {
        mockMvc.perform(patch(CHANGE).with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"stock\": -1, \"expectedStock\": 3}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.stock").value("Stock cannot be negative"));
        verify(service, never()).changeStock(anyLong(), any());
    }

    @Test
    void aMissingValueIsRefusedInsteadOfBecomingZero() throws Exception {
        mockMvc.perform(patch(CHANGE).with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"expectedStock\": 3}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.stock").value("Stock is required"));
        mockMvc.perform(patch(CHANGE).with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"stock\": 20}"))
                .andExpect(status().isBadRequest());
        verify(service, never()).changeStock(anyLong(), any());
    }

    @Test
    void aStockChangedMeanwhileGives409WithTheMessage() throws Exception {
        given(service.changeStock(eq(7L), any())).willThrow(new ConflictException("The stock changed to 2"));

        mockMvc.perform(patch(CHANGE).with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"stock\": 20, \"expectedStock\": 3}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("The stock changed to 2"));
    }

    @Test
    void otherRolesCannotSeeOrSetTheStock() throws Exception {
        for (Role role : List.of(Role.CUSTOMER, Role.SALES_MANAGER, Role.SUPPORT_AGENT)) {
            mockMvc.perform(get(LIST).with(loggedIn(role))).andExpect(status().isForbidden());
            mockMvc.perform(patch(CHANGE).with(loggedIn(role))
                    .contentType(MediaType.APPLICATION_JSON).content("{\"stock\": 20, \"expectedStock\": 3}"))
                    .andExpect(status().isForbidden());
        }
        verify(service, never()).changeStock(anyLong(), any());
    }

    @Test
    void guestsMustLogIn() throws Exception {
        mockMvc.perform(get(LIST)).andExpect(status().isUnauthorized());
    }
}
