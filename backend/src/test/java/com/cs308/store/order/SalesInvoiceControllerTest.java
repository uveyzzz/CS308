package com.cs308.store.order;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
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
import com.cs308.store.common.FieldValidationException;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.common.PageResponse;
import com.cs308.store.config.SecurityConfig;
import com.cs308.store.user.Role;

/** SCRUM-63 and SCRUM-68: who may read invoices and what the sales manager's pages receive. */
@WebMvcTest(SalesInvoiceController.class)
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class SalesInvoiceControllerTest {

    private static final String LIST = "/api/admin/sales/invoices";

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
    void salesManagerSeesEveryColumnOfTheList() throws Exception {
        SalesInvoiceRow row = new SalesInvoiceRow(3L, "INV-2026-000042", Instant.parse("2026-12-05T09:30:00Z"), 42L,
                "Ali Veli", "ali@test.com", new BigDecimal("279.80"), OrderStatus.IN_TRANSIT, InvoiceType.SALE);
        given(salesInvoiceService.invoices("2026-12-01", "2026-12-31", null, 0, 20))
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
        given(salesInvoiceService.invoices("2026-12-10", "2026-12-01", null, 0, 20))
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
        verify(salesInvoiceService, never()).invoices(any(), any(), any(), anyInt(), anyInt());
    }

    @Test
    void guestGets401() throws Exception {
        mockMvc.perform(get(LIST).param("from", "2026-12-01").param("to", "2026-12-31"))
                .andExpect(status().isUnauthorized());
    }

    /** SCRUM-76: the list can show only sales or only return invoices. */
    @Test
    void theTypeFilterIsPassedOnAndEachRowSaysItsType() throws Exception {
        SalesInvoiceRow row = new SalesInvoiceRow(9L, "RET-2026-000003", Instant.parse("2026-12-26T09:30:00Z"), 42L,
                "Ali Veli", "ali@test.com", new BigDecimal("79.90"), OrderStatus.DELIVERED, InvoiceType.RETURN);
        given(salesInvoiceService.invoices("2026-12-01", "2026-12-31", "RETURN", 0, 20))
                .willReturn(new PageResponse<>(List.of(row), 0, 20, 1, 1));

        mockMvc.perform(get(LIST).param("from", "2026-12-01").param("to", "2026-12-31").param("type", "RETURN")
                .with(loggedIn(Role.SALES_MANAGER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].invoiceNumber").value("RET-2026-000003"))
                .andExpect(jsonPath("$.content[0].type").value("RETURN"));
    }

    // SCRUM-68: one invoice and its PDF.

    @Test
    void salesManagerOpensAnyInvoiceAsJson() throws Exception {
        given(invoiceService.getForSalesManager(3L)).willReturn(new InvoiceResponse(3L, "INV-2026-000042",
                Instant.parse("2026-12-05T09:30:00Z"), 42L, "Ali Veli", "ali@test.com", "12345678901",
                "Kadikoy, Istanbul", "Tuzla, Istanbul", "1111",
                List.of(new InvoiceResponse.Line("Basic Tee", "M / Black", 2, new BigDecimal("79.90"),
                        new BigDecimal("159.80"))),
                new BigDecimal("159.80"), InvoiceType.SALE));

        mockMvc.perform(get(LIST + "/3").with(loggedIn(Role.SALES_MANAGER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.invoiceNumber").value("INV-2026-000042"))
                .andExpect(jsonPath("$.customerName").value("Ali Veli"))
                .andExpect(jsonPath("$.customerTaxId").value("12345678901"))
                .andExpect(jsonPath("$.lines[0].productName").value("Basic Tee"))
                .andExpect(jsonPath("$.totalAmount").value(159.80));
    }

    @Test
    void salesManagerGetsThePdfToShowInTheBrowser() throws Exception {
        given(invoiceService.pdfForSalesManager(3L))
                .willReturn(new InvoiceService.InvoicePdf("INV-2026-000042.pdf", new byte[] { 37, 80, 68, 70 }));

        mockMvc.perform(get(LIST + "/3/pdf").with(loggedIn(Role.SALES_MANAGER)))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(header().string("Content-Disposition", "inline; filename=\"INV-2026-000042.pdf\""))
                .andExpect(content().bytes(new byte[] { 37, 80, 68, 70 }));
    }

    @Test
    void anUnknownInvoiceIs404() throws Exception {
        given(invoiceService.getForSalesManager(999L)).willThrow(new NotFoundException("Invoice not found"));

        mockMvc.perform(get(LIST + "/999").with(loggedIn(Role.SALES_MANAGER)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Invoice not found"));
    }

    @Test
    void onlySalesManagersOpenAnInvoiceOrItsPdf() throws Exception {
        for (Role role : List.of(Role.CUSTOMER, Role.PRODUCT_MANAGER, Role.SUPPORT_AGENT)) {
            mockMvc.perform(get(LIST + "/3").with(loggedIn(role))).andExpect(status().isForbidden());
            mockMvc.perform(get(LIST + "/3/pdf").with(loggedIn(role))).andExpect(status().isForbidden());
        }
        mockMvc.perform(get(LIST + "/3/pdf")).andExpect(status().isUnauthorized());
        verify(invoiceService, never()).getForSalesManager(anyLong());
        verify(invoiceService, never()).pdfForSalesManager(anyLong());
    }
}
