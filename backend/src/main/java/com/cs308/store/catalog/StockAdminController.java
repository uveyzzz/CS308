package com.cs308.store.catalog;

import java.util.List;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;

/**
 * Stock management for the product manager (SCRUM-70). Under /api/admin/products, which
 * SecurityConfig opens only to PRODUCT_MANAGER; kept apart from ProductAdminController because
 * adding or removing a product and counting what is on the shelf are different jobs.
 */
@RestController
@RequestMapping("/api/admin/products")
@PreAuthorize("hasRole('PRODUCT_MANAGER')")
public class StockAdminController {

    private final StockAdminService service;

    public StockAdminController(StockAdminService service) {
        this.service = service;
    }

    /** GET /api/admin/products/stock: every size and colour with its stock. */
    @GetMapping("/stock")
    public List<StockRow> stock() {
        return service.stock();
    }

    /**
     * PATCH /api/admin/products/variants/7/stock with {"stock": 12, "expectedStock": 10}.
     * 400 for a negative or missing value, 404 for an unknown variant, 409 if the stock changed meanwhile.
     */
    @PatchMapping("/variants/{variantId}/stock")
    public StockChangeResponse changeStock(@PathVariable long variantId,
            @Valid @RequestBody StockChangeRequest request) {
        return service.changeStock(variantId, request);
    }
}
