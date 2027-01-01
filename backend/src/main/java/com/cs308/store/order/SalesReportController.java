package com.cs308.store.order;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Revenue and profit/loss for sales managers (SCRUM-67, requirement 11). The path is under
 * /api/admin/sales, which SecurityConfig also limits to SALES_MANAGER.
 */
@RestController
@RequestMapping("/api/admin/sales/report")
@PreAuthorize("hasRole('SALES_MANAGER')")
public class SalesReportController {

    private final SalesReportService service;

    public SalesReportController(SalesReportService service) {
        this.service = service;
    }

    /** GET /api/admin/sales/report?from=2026-12-01&to=2026-12-31: totals and one entry per day. */
    @GetMapping
    public SalesReport report(@RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        return service.report(from, to);
    }
}
