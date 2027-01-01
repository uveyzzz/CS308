package com.cs308.store.order;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.cs308.store.common.PageResponse;

/**
 * Invoices for sales managers (requirement 11): the list in a date range (SCRUM-63) and any single
 * invoice as JSON or as its PDF (SCRUM-68). The paths are under /api/admin/sales,
 * which SecurityConfig also limits to SALES_MANAGER, so a forgotten annotation cannot open them.
 */
@RestController
@RequestMapping("/api/admin/sales/invoices")
@PreAuthorize("hasRole('SALES_MANAGER')")
public class SalesInvoiceController {

    private final SalesInvoiceService salesInvoiceService;
    private final InvoiceService invoiceService;

    public SalesInvoiceController(SalesInvoiceService salesInvoiceService, InvoiceService invoiceService) {
        this.salesInvoiceService = salesInvoiceService;
        this.invoiceService = invoiceService;
    }

    /**
     * GET /api/admin/sales/invoices?from=2026-12-01&to=2026-12-31: newest first, both days included.
     * type=SALE or type=RETURN lists only that kind (SCRUM-76).
     * A missing or unreadable date, or an end before the start, is a 400 on that field.
     */
    @GetMapping
    public PageResponse<SalesInvoiceRow> invoices(@RequestParam(required = false) String from,
            @RequestParam(required = false) String to, @RequestParam(required = false) String type,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return salesInvoiceService.invoices(from, to, type, page, size);
    }

    /** GET /api/admin/sales/invoices/3: one invoice, the same JSON a customer gets for their own order. */
    @GetMapping("/{invoiceId}")
    public InvoiceResponse invoice(@PathVariable long invoiceId) {
        return invoiceService.getForSalesManager(invoiceId);
    }

    /** GET /api/admin/sales/invoices/3/pdf: the invoice's PDF, made by the same renderer as the emailed one. */
    @GetMapping("/{invoiceId}/pdf")
    public ResponseEntity<byte[]> pdf(@PathVariable long invoiceId) {
        InvoiceService.InvoicePdf pdf = invoiceService.pdfForSalesManager(invoiceId);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.inline().filename(pdf.fileName()).build().toString())
                .body(pdf.content());
    }
}
