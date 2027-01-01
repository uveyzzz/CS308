package com.cs308.store.order;

import static org.mockito.BDDMockito.given;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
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
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.cs308.store.auth.JwtService;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.config.SecurityConfig;
import com.cs308.store.user.Role;

@WebMvcTest(InvoiceController.class)
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class InvoiceControllerTest {

    private static final long USER_ID = 7L;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private InvoiceService invoiceService;

    private static RequestPostProcessor customer() {
        return authentication(new UsernamePasswordAuthenticationToken(USER_ID, null,
                List.of(new SimpleGrantedAuthority(Role.CUSTOMER.authority()))));
    }

    @Test
    void guestMustLogIn() throws Exception {
        mockMvc.perform(get("/api/orders/42/invoice")).andExpect(status().isUnauthorized());
    }

    @Test
    void ownerGetsTheInvoiceAsJson() throws Exception {
        given(invoiceService.getForCustomer(USER_ID, 42L)).willReturn(new InvoiceResponse(1L, "INV-2026-000042",
                Instant.now(), 42L, "Ali Veli", "ali@test.com", null, "Tuzla", "Tuzla", "1111", List.of(),
                new BigDecimal("279.80"), InvoiceType.SALE));

        mockMvc.perform(get("/api/orders/42/invoice").with(customer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.invoiceNumber").value("INV-2026-000042"))
                .andExpect(jsonPath("$.totalAmount").value(279.80));
    }

    @Test
    void ownerGetsThePdf() throws Exception {
        given(invoiceService.pdfForCustomer(USER_ID, 42L))
                .willReturn(new InvoiceService.InvoicePdf("INV-2026-000042.pdf", new byte[] { 37, 80, 68, 70 }));

        mockMvc.perform(get("/api/orders/42/invoice/pdf").with(customer()))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(header().string("Content-Disposition", "inline; filename=\"INV-2026-000042.pdf\""))
                .andExpect(content().bytes(new byte[] { 37, 80, 68, 70 }));
    }

    @Test
    void someoneElsesInvoiceIsNotFound() throws Exception {
        given(invoiceService.getForCustomer(USER_ID, 43L)).willThrow(new NotFoundException("Invoice not found"));

        mockMvc.perform(get("/api/orders/43/invoice").with(customer()))
                .andExpect(status().isNotFound());
    }
}
