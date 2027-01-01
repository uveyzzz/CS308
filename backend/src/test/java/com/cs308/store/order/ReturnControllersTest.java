package com.cs308.store.order;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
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
import com.cs308.store.common.ConflictException;
import com.cs308.store.common.PageResponse;
import com.cs308.store.config.SecurityConfig;
import com.cs308.store.user.Role;

/** SCRUM-66: who may ask for, see and decide on returns, and the JSON of both sides. */
@WebMvcTest({ ReturnController.class, SalesReturnController.class })
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class ReturnControllersTest {

    private static final long USER_ID = 7L;
    private static final String ASK = "/api/orders/5/returns";
    private static final String MANAGE = "/api/admin/sales/returns";
    private static final String BODY = "{\"orderItemId\": 9, \"quantity\": 1, \"reason\": \"Too small\"}";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ReturnService returnService;

    @MockitoBean
    private InvoiceService invoiceService;

    private static RequestPostProcessor loggedIn(Role role) {
        return authentication(new UsernamePasswordAuthenticationToken(USER_ID, null,
                List.of(new SimpleGrantedAuthority(role.authority()))));
    }

    private static ReturnSummary summary(ReturnStatus status) {
        return new ReturnSummary(3L, 9L, 1, status, new BigDecimal("80.00"), Instant.parse("2026-12-26T09:00:00Z"),
                null, null);
    }

    @Test
    void customerAsksForAReturn() throws Exception {
        given(returnService.request(USER_ID, 5L, new NewReturnRequest(9L, 1, "Too small")))
                .willReturn(summary(ReturnStatus.REQUESTED));

        mockMvc.perform(post(ASK).with(loggedIn(Role.CUSTOMER)).contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("REQUESTED"))
                .andExpect(jsonPath("$.refundAmount").value(80.00));
    }

    @Test
    void quantityBelowOneIsA400() throws Exception {
        mockMvc.perform(post(ASK).with(loggedIn(Role.CUSTOMER)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"orderItemId\": 9, \"quantity\": 0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.quantity").value("Return at least 1 item"));
        verify(returnService, never()).request(anyLong(), anyLong(), any());
    }

    @Test
    void guestsAndStaffCannotAskForAReturn() throws Exception {
        mockMvc.perform(post(ASK).contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post(ASK).with(loggedIn(Role.SALES_MANAGER)).contentType(MediaType.APPLICATION_JSON)
                .content(BODY)).andExpect(status().isForbidden());
        verify(returnService, never()).request(anyLong(), anyLong(), any());
    }

    /** SCRUM-76. */
    @Test
    void customerDownloadsTheReturnInvoice() throws Exception {
        given(invoiceService.returnPdfForCustomer(USER_ID, 5L, 3L))
                .willReturn(new InvoiceService.InvoicePdf("RET-2026-000003.pdf", new byte[] { 37, 80 }));

        mockMvc.perform(get(ASK + "/3/invoice/pdf").with(loggedIn(Role.CUSTOMER)))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(content().bytes(new byte[] { 37, 80 }));
        mockMvc.perform(get(ASK + "/3/invoice/pdf").with(loggedIn(Role.SALES_MANAGER)))
                .andExpect(status().isForbidden());
    }

    @Test
    void salesManagerSeesTheOpenReturns() throws Exception {
        ReturnRow row = new ReturnRow(3L, 5L, "Ada Lovelace", "ada@example.com", "Basic Tee", "M / Black", 1,
                new BigDecimal("80.00"), "Too small", ReturnStatus.REQUESTED, Instant.parse("2026-12-20T09:00:00Z"),
                Instant.parse("2026-12-26T09:00:00Z"), null);
        given(returnService.list(true, 0, 20)).willReturn(new PageResponse<>(List.of(row), 0, 20, 1, 1));

        mockMvc.perform(get(MANAGE).param("open", "true").with(loggedIn(Role.SALES_MANAGER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].returnId").value(3))
                .andExpect(jsonPath("$.content[0].customerName").value("Ada Lovelace"))
                .andExpect(jsonPath("$.content[0].reason").value("Too small"))
                .andExpect(jsonPath("$.content[0].status").value("REQUESTED"));
    }

    @Test
    void salesManagerMovesAReturn() throws Exception {
        given(returnService.changeStatus(3L, ReturnStatus.APPROVED)).willReturn(summary(ReturnStatus.APPROVED));

        mockMvc.perform(patch(MANAGE + "/3").with(loggedIn(Role.SALES_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"APPROVED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));
    }

    @Test
    void aStepThatIsNotAllowedIsA409() throws Exception {
        given(returnService.changeStatus(3L, ReturnStatus.REFUNDED)).willThrow(new ConflictException("Not approved"));

        mockMvc.perform(patch(MANAGE + "/3").with(loggedIn(Role.SALES_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"REFUNDED\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Not approved"));
    }

    @Test
    void onlySalesManagersManageReturns() throws Exception {
        for (Role role : List.of(Role.CUSTOMER, Role.PRODUCT_MANAGER, Role.SUPPORT_AGENT)) {
            mockMvc.perform(get(MANAGE).with(loggedIn(role))).andExpect(status().isForbidden());
            mockMvc.perform(patch(MANAGE + "/3").with(loggedIn(role)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"status\": \"REFUNDED\"}")).andExpect(status().isForbidden());
        }
        verify(returnService, never()).changeStatus(anyLong(), any());
    }
}
