package com.cs308.store.order;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;

/** The customer's side of returns (SCRUM-66). SecurityConfig also limits it to customers. */
@RestController
@RequestMapping("/api/orders/{orderId}/returns")
@PreAuthorize("hasRole('CUSTOMER')")
public class ReturnController {

    private final ReturnService returnService;
    private final InvoiceService invoiceService;

    public ReturnController(ReturnService returnService, InvoiceService invoiceService) {
        this.returnService = returnService;
        this.invoiceService = invoiceService;
    }

    /**
     * POST /api/orders/5/returns: 201 with the new return, 404 if it is not the customer's order,
     * 409 if the order is not delivered, is too old or nothing is left to return.
     */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ReturnSummary request(@AuthenticationPrincipal Long userId, @PathVariable long orderId,
            @Valid @RequestBody NewReturnRequest request) {
        return returnService.request(userId, orderId, request);
    }

    /** GET /api/orders/5/returns/3/invoice/pdf: the return invoice (SCRUM-76), the same file as in the email. */
    @GetMapping("/{returnId}/invoice/pdf")
    public ResponseEntity<byte[]> invoicePdf(@AuthenticationPrincipal Long userId, @PathVariable long orderId,
            @PathVariable long returnId) {
        InvoiceService.InvoicePdf pdf = invoiceService.returnPdfForCustomer(userId, orderId, returnId);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.inline().filename(pdf.fileName()).build().toString())
                .body(pdf.content());
    }
}
