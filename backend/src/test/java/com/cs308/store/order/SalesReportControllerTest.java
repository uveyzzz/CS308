package com.cs308.store.order;

import static org.mockito.BDDMockito.given;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.LocalDate;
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
import com.cs308.store.config.SecurityConfig;
import com.cs308.store.user.Role;

/** SCRUM-67: only sales managers see revenue and profit. */
@WebMvcTest(SalesReportController.class)
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class SalesReportControllerTest {

    private static final String REPORT = "/api/admin/sales/report";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private SalesReportService service;

    private static RequestPostProcessor loggedIn(Role role) {
        return authentication(new UsernamePasswordAuthenticationToken(2L, null,
                List.of(new SimpleGrantedAuthority(role.authority()))));
    }

    @Test
    void salesManagerGetsTotalsAndDays() throws Exception {
        LocalDate day = LocalDate.of(2026, 12, 1);
        given(service.report("2026-12-01", "2026-12-01")).willReturn(new SalesReport(day, day,
                new SalesReport.Figures(new BigDecimal("200.00"), BigDecimal.ZERO, new BigDecimal("80.00"),
                        new BigDecimal("120.00"), 1),
                List.of(new SalesReport.Day(day, new BigDecimal("200.00"), BigDecimal.ZERO, new BigDecimal("80.00"),
                        new BigDecimal("120.00"), 1))));

        mockMvc.perform(get(REPORT).param("from", "2026-12-01").param("to", "2026-12-01")
                .with(loggedIn(Role.SALES_MANAGER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.from").value("2026-12-01"))
                .andExpect(jsonPath("$.totals.revenue").value(200.00))
                .andExpect(jsonPath("$.totals.profit").value(120.00))
                .andExpect(jsonPath("$.days[0].date").value("2026-12-01"))
                .andExpect(jsonPath("$.days[0].cost").value(80.00));
    }

    @Test
    void otherRolesAndGuestsCannotSeeTheReport() throws Exception {
        mockMvc.perform(get(REPORT)).andExpect(status().isUnauthorized());
        for (Role role : List.of(Role.CUSTOMER, Role.PRODUCT_MANAGER)) {
            mockMvc.perform(get(REPORT).with(loggedIn(role))).andExpect(status().isForbidden());
        }
    }

    @Test
    void wrongDatesAreAFieldError() throws Exception {
        given(service.report("2026-12-31", "2026-12-01"))
                .willThrow(new FieldValidationException("to", "The end date cannot be before the start date"));

        mockMvc.perform(get(REPORT).param("from", "2026-12-31").param("to", "2026-12-01")
                .with(loggedIn(Role.SALES_MANAGER)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.to").value("The end date cannot be before the start date"));
    }
}
