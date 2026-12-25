package com.cs308.store.catalog;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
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
import com.cs308.store.common.NotFoundException;
import com.cs308.store.config.SecurityConfig;
import com.cs308.store.user.Role;

/** SCRUM-62: only sales managers change prices and discounts, and bad input is rejected per field. */
@WebMvcTest(SalesPricingController.class)
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class SalesPricingControllerTest {

    private static final String PRODUCTS = "/api/admin/sales/products";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private SalesPricingService service;

    private static RequestPostProcessor loggedIn(Role role) {
        return authentication(new UsernamePasswordAuthenticationToken(2L, null,
                List.of(new SimpleGrantedAuthority(role.authority()))));
    }

    private static SalesProductRow row(String price, String rate, String finalPrice) {
        return new SalesProductRow(7L, "Linen Shirt", "linen-shirt", "Tops", new BigDecimal(price),
                new BigDecimal(rate), new BigDecimal(finalPrice), 12, "/img/linen-shirt.jpg");
    }

    @Test
    void salesManagerSeesPricesAndDiscounts() throws Exception {
        given(service.products()).willReturn(List.of(row("100.00", "20.00", "80.00")));

        mockMvc.perform(get(PRODUCTS).with(loggedIn(Role.SALES_MANAGER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(7))
                .andExpect(jsonPath("$[0].categoryName").value("Tops"))
                .andExpect(jsonPath("$[0].price").value(100.00))
                .andExpect(jsonPath("$[0].discountRate").value(20.00))
                .andExpect(jsonPath("$[0].finalPrice").value(80.00));
    }

    @Test
    void otherRolesAndGuestsCannotSeeOrChangePrices() throws Exception {
        mockMvc.perform(get(PRODUCTS)).andExpect(status().isUnauthorized());
        mockMvc.perform(get(PRODUCTS).with(loggedIn(Role.PRODUCT_MANAGER))).andExpect(status().isForbidden());
        mockMvc.perform(get(PRODUCTS).with(loggedIn(Role.CUSTOMER))).andExpect(status().isForbidden());
        mockMvc.perform(patch(PRODUCTS + "/7/price").with(loggedIn(Role.CUSTOMER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"price\": 1}"))
                .andExpect(status().isForbidden());
        verify(service, never()).changePrice(anyLong(), any());
    }

    @Test
    void changesThePriceOfOneProduct() throws Exception {
        given(service.changePrice(7L, new BigDecimal("120.00"))).willReturn(row("120.00", "20.00", "96.00"));

        mockMvc.perform(patch(PRODUCTS + "/7/price").with(loggedIn(Role.SALES_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"price\": 120.00}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.price").value(120.00))
                .andExpect(jsonPath("$.finalPrice").value(96.00));
    }

    @Test
    void rejectsAZeroOrBadlyRoundedPrice() throws Exception {
        mockMvc.perform(patch(PRODUCTS + "/7/price").with(loggedIn(Role.SALES_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"price\": 0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.price").exists());
        mockMvc.perform(patch(PRODUCTS + "/7/price").with(loggedIn(Role.SALES_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"price\": 10.999}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.price").exists());
        verify(service, never()).changePrice(anyLong(), any());
    }

    @Test
    void unknownProductIsNotFound() throws Exception {
        given(service.changePrice(9L, BigDecimal.TEN.setScale(2))).willThrow(new NotFoundException("Product not found"));

        mockMvc.perform(patch(PRODUCTS + "/9/price").with(loggedIn(Role.SALES_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"price\": 10.00}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void discountsTheSelectedProducts() throws Exception {
        given(service.applyDiscount(List.of(7L), new BigDecimal("25"))).willReturn(List.of(row("100.00", "25.00", "75.00")));

        mockMvc.perform(post(PRODUCTS + "/discount").with(loggedIn(Role.SALES_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"productIds\": [7], \"discountRate\": 25}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].discountRate").value(25.00))
                .andExpect(jsonPath("$[0].finalPrice").value(75.00));
    }

    @Test
    void rejectsAnEmptySelectionOrARateOf100OrMore() throws Exception {
        mockMvc.perform(post(PRODUCTS + "/discount").with(loggedIn(Role.SALES_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"productIds\": [], \"discountRate\": 10}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.productIds").exists());
        mockMvc.perform(post(PRODUCTS + "/discount").with(loggedIn(Role.SALES_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"productIds\": [7], \"discountRate\": 100}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.discountRate").exists());
        mockMvc.perform(post(PRODUCTS + "/discount").with(loggedIn(Role.SALES_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"productIds\": [7], \"discountRate\": -5}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.discountRate").exists());
        verify(service, never()).applyDiscount(anyList(), any());
    }
}
