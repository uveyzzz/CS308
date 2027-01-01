package com.cs308.store.order;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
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
import com.cs308.store.common.PageResponse;
import com.cs308.store.config.SecurityConfig;
import com.cs308.store.user.Role;

/** SCRUM-80: the product manager reads invoices, and nothing else of the sales manager's area opens. */
@WebMvcTest(ProductManagerInvoiceController.class)
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class ProductManagerInvoiceControllerTest {

    private static final String LIST = "/api/admin/products/invoices";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private SalesInvoiceService salesInvoiceService;

    @MockitoBean
    private InvoiceService invoiceService;

    private static RequestPostProcessor loggedIn(Role role) {
        return authentication(new UsernamePasswordAuthenticationToken(2L, null,
                List.of(new SimpleGrantedAuthority(role.authority()))));
    }

    @Test
    void productManagerSeesTheInvoiceList() throws Exception {
        SalesInvoiceRow row = new SalesInvoiceRow(3L, "INV-2026-000042", Instant.parse("2026-12-05T09:30:00Z"), 42L,
                "Ali Veli", "ali@test.com", new BigDecimal("279.80"), OrderStatus.IN_TRANSIT, InvoiceType.SALE);
        given(salesInvoiceService.invoices("2026-12-01", "2026-12-31", null, 0, 20))
                .willReturn(new PageResponse<>(List.of(row), 0, 20, 1, 1));

        mockMvc.perform(get(LIST).param("from", "2026-12-01").param("to", "2026-12-31")
                .with(loggedIn(Role.PRODUCT_MANAGER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].invoiceNumber").value("INV-2026-000042"))
                .andExpect(jsonPath("$.content[0].customerName").value("Ali Veli"))
                .andExpect(jsonPath("$.content[0].totalAmount").value(279.80));
    }

    /** SCRUM-76: the list has an All / Sales / Returns filter for the product manager too. */
    @Test
    void productManagerCanListOnlyReturnInvoices() throws Exception {
        SalesInvoiceRow row = new SalesInvoiceRow(4L, "RET-2026-000003", Instant.parse("2026-12-06T09:30:00Z"), 42L,
                "Ali Veli", "ali@test.com", new BigDecimal("79.90"), OrderStatus.DELIVERED, 3L);
        given(salesInvoiceService.invoices("2026-12-01", "2026-12-31", "RETURN", 0, 20))
                .willReturn(new PageResponse<>(List.of(row), 0, 20, 1, 1));

        mockMvc.perform(get(LIST).param("from", "2026-12-01").param("to", "2026-12-31").param("type", "RETURN")
                .with(loggedIn(Role.PRODUCT_MANAGER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].invoiceNumber").value("RET-2026-000003"))
                .andExpect(jsonPath("$.content[0].type").value("RETURN"));
    }

    @Test
    void productManagerOpensOneInvoice() throws Exception {
        given(invoiceService.getForSalesManager(3L)).willReturn(new InvoiceResponse(3L, "INV-2026-000042",
                Instant.parse("2026-12-05T09:30:00Z"), 42L, "Ali Veli", "ali@test.com", "12345678901",
                "Kadikoy, Istanbul", "Tuzla, Istanbul", "1111",
                List.of(new InvoiceResponse.Line("Basic Tee", "M / Black", 2, new BigDecimal("79.90"),
                        new BigDecimal("159.80"))),
                new BigDecimal("159.80"), InvoiceType.SALE));

        mockMvc.perform(get(LIST + "/3").with(loggedIn(Role.PRODUCT_MANAGER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.invoiceNumber").value("INV-2026-000042"))
                .andExpect(jsonPath("$.lines[0].productName").value("Basic Tee"));
    }

    @Test
    void productManagerGetsThePdf() throws Exception {
        given(invoiceService.pdfForSalesManager(3L))
                .willReturn(new InvoiceService.InvoicePdf("INV-2026-000042.pdf", new byte[] { 37, 80, 68, 70 }));

        mockMvc.perform(get(LIST + "/3/pdf").with(loggedIn(Role.PRODUCT_MANAGER)))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(content().bytes(new byte[] { 37, 80, 68, 70 }));
    }

    @Test
    void invoicesAreReadOnly() throws Exception {
        mockMvc.perform(post(LIST).with(loggedIn(Role.PRODUCT_MANAGER))).andExpect(status().isMethodNotAllowed());
        mockMvc.perform(delete(LIST + "/3").with(loggedIn(Role.PRODUCT_MANAGER))).andExpect(status().isMethodNotAllowed());
    }

    @Test
    void pricesDiscountsAndRefundsStayClosedToTheProductManager() throws Exception {
        mockMvc.perform(get("/api/admin/sales/invoices").with(loggedIn(Role.PRODUCT_MANAGER)))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/admin/sales/products/5/price").with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"price\": 1}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/admin/sales/products/discount").with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"productIds\": [5], \"discountRate\": 50}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/sales/returns").with(loggedIn(Role.PRODUCT_MANAGER)))
                .andExpect(status().isForbidden());
    }

    @Test
    void otherRolesCannotUseTheProductManagersInvoicePages() throws Exception {
        for (Role role : List.of(Role.CUSTOMER, Role.SALES_MANAGER, Role.SUPPORT_AGENT)) {
            mockMvc.perform(get(LIST).with(loggedIn(role))).andExpect(status().isForbidden());
            mockMvc.perform(get(LIST + "/3/pdf").with(loggedIn(role))).andExpect(status().isForbidden());
        }
        verify(salesInvoiceService, never()).invoices(any(), any(), any(), anyInt(), anyInt());
        verify(invoiceService, never()).pdfForSalesManager(anyLong());
    }

    @Test
    void guestsMustLogIn() throws Exception {
        mockMvc.perform(get(LIST)).andExpect(status().isUnauthorized());
    }
}
