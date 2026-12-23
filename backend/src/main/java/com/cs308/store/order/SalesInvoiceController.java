package com.cs308.store.order;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.cs308.store.common.PageResponse;

/**
 * Invoices for sales managers (SCRUM-63, requirement 11). The paths are under /api/admin/sales,
 * which SecurityConfig also limits to SALES_MANAGER, so a forgotten annotation cannot open them.
 */
@RestController
@RequestMapping("/api/admin/sales/invoices")
@PreAuthorize("hasRole('SALES_MANAGER')")
public class SalesInvoiceController {

    private final SalesInvoiceService salesInvoiceService;

    public SalesInvoiceController(SalesInvoiceService salesInvoiceService) {
        this.salesInvoiceService = salesInvoiceService;
    }

    /**
     * GET /api/admin/sales/invoices?from=2026-12-01&to=2026-12-31: newest first, both days included.
     * A missing or unreadable date, or an end before the start, is a 400 on that field.
     */
    @GetMapping
    public PageResponse<SalesInvoiceRow> invoices(@RequestParam(required = false) String from,
            @RequestParam(required = false) String to, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return salesInvoiceService.invoices(from, to, page, size);
    }
}
