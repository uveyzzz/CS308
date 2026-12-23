package com.cs308.store.order;

import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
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
import com.cs308.store.common.FieldValidationException;
import com.cs308.store.common.PageResponse;
import com.cs308.store.config.SecurityConfig;
import com.cs308.store.user.Role;

/** SCRUM-63: who may list invoices and the JSON the sales manager's page reads. */
@WebMvcTest(SalesInvoiceController.class)
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class SalesInvoiceControllerTest {

    private static final String LIST = "/api/admin/sales/invoices";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private SalesInvoiceService salesInvoiceService;

    private static RequestPostProcessor loggedIn(Role role) {
        return authentication(new UsernamePasswordAuthenticationToken(2L, null,
                List.of(new SimpleGrantedAuthority(role.authority()))));
    }

    @Test
    void salesManagerSeesEveryColumnOfTheList() throws Exception {
        SalesInvoiceRow row = new SalesInvoiceRow(3L, "INV-2026-000042", Instant.parse("2026-12-05T09:30:00Z"), 42L,
                "Ali Veli", "ali@test.com", new BigDecimal("279.80"), OrderStatus.IN_TRANSIT);
        given(salesInvoiceService.invoices("2026-12-01", "2026-12-31", 0, 20))
                .willReturn(new PageResponse<>(List.of(row), 0, 20, 1, 1));

        mockMvc.perform(get(LIST).param("from", "2026-12-01").param("to", "2026-12-31")
                .with(loggedIn(Role.SALES_MANAGER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].invoiceId").value(3))
                .andExpect(jsonPath("$.content[0].invoiceNumber").value("INV-2026-000042"))
                .andExpect(jsonPath("$.content[0].issuedAt").value("2026-12-05T09:30:00Z"))
                .andExpect(jsonPath("$.content[0].orderId").value(42))
                .andExpect(jsonPath("$.content[0].customerName").value("Ali Veli"))
                .andExpect(jsonPath("$.content[0].customerEmail").value("ali@test.com"))
                .andExpect(jsonPath("$.content[0].totalAmount").value(279.80))
                .andExpect(jsonPath("$.content[0].orderStatus").value("IN_TRANSIT"))
                .andExpect(jsonPath("$.totalPages").value(1));
    }

    @Test
    void aWrongRangeIsA400OnTheField() throws Exception {
        given(salesInvoiceService.invoices("2026-12-10", "2026-12-01", 0, 20))
                .willThrow(new FieldValidationException("to", "The end date cannot be before the start date"));

        mockMvc.perform(get(LIST).param("from", "2026-12-10").param("to", "2026-12-01")
                .with(loggedIn(Role.SALES_MANAGER)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.to").value("The end date cannot be before the start date"));
    }

    @Test
    void customersAndOtherStaffGet403() throws Exception {
        for (Role role : List.of(Role.CUSTOMER, Role.PRODUCT_MANAGER, Role.SUPPORT_AGENT)) {
            mockMvc.perform(get(LIST).param("from", "2026-12-01").param("to", "2026-12-31").with(loggedIn(role)))
                    .andExpect(status().isForbidden());
        }
        verify(salesInvoiceService, never()).invoices(anyString(), anyString(), anyInt(), anyInt());
    }

    @Test
    void guestGets401() throws Exception {
        mockMvc.perform(get(LIST).param("from", "2026-12-01").param("to", "2026-12-31"))
                .andExpect(status().isUnauthorized());
    }
}
