package com.cs308.store.order;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The invoice of the logged-in customer's order (requirement 4). Only the order's owner can read it;
 * for anyone else it does not exist (404).
 */
@RestController
@RequestMapping("/api/orders/{orderId}/invoice")
public class InvoiceController {

    private final InvoiceService invoiceService;

    public InvoiceController(InvoiceService invoiceService) {
        this.invoiceService = invoiceService;
    }

    /** GET /api/orders/{orderId}/invoice: the invoice as JSON. */
    @GetMapping
    public InvoiceResponse get(@AuthenticationPrincipal Long userId, @PathVariable long orderId) {
        return invoiceService.getForCustomer(userId, orderId);
    }

    /** GET /api/orders/{orderId}/invoice/pdf: the same invoice as a PDF, shown in the browser. */
    @GetMapping("/pdf")
    public ResponseEntity<byte[]> pdf(@AuthenticationPrincipal Long userId, @PathVariable long orderId) {
        InvoiceService.InvoicePdf pdf = invoiceService.pdfForCustomer(userId, orderId);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.inline().filename(pdf.fileName()).build().toString())
                .body(pdf.content());
    }
}
