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
 * Read-only invoices for the product manager (SCRUM-80, requirement 12). The same list, invoice and
 * PDF the sales manager gets (SCRUM-63, SCRUM-68), served by the same services, but under
 * /api/admin/products, which SecurityConfig opens only to PRODUCT_MANAGER. Only GET endpoints exist
 * here, and prices, discounts and refunds stay under /api/admin/sales, which stays closed to this role.
 */
@RestController
@RequestMapping("/api/admin/products/invoices")
@PreAuthorize("hasRole('PRODUCT_MANAGER')")
public class ProductManagerInvoiceController {

    private final SalesInvoiceService salesInvoiceService;
    private final InvoiceService invoiceService;

    public ProductManagerInvoiceController(SalesInvoiceService salesInvoiceService, InvoiceService invoiceService) {
        this.salesInvoiceService = salesInvoiceService;
        this.invoiceService = invoiceService;
    }

    /** GET /api/admin/products/invoices?from=2026-12-01&to=2026-12-31: the sales manager's list, with the same type filter. */
    @GetMapping
    public PageResponse<SalesInvoiceRow> invoices(@RequestParam(required = false) String from,
            @RequestParam(required = false) String to, @RequestParam(required = false) String type,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return salesInvoiceService.invoices(from, to, type, page, size);
    }

    /**
     * GET /api/admin/products/invoices/3. The service method is named for the sales manager, its
     * first user; it only reads the invoice, and the role check is done here and in SecurityConfig.
     */
    @GetMapping("/{invoiceId}")
    public InvoiceResponse invoice(@PathVariable long invoiceId) {
        return invoiceService.getForSalesManager(invoiceId);
    }

    /** GET /api/admin/products/invoices/3/pdf: the same PDF the customer was emailed. */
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
