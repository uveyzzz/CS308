package com.cs308.store.catalog;

import java.util.List;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;

/**
 * Prices and discounts for sales managers (SCRUM-62, requirement 11). The paths are under
 * /api/admin/sales, which SecurityConfig also limits to SALES_MANAGER, so a forgotten annotation
 * cannot open them.
 */
@RestController
@RequestMapping("/api/admin/sales/products")
@PreAuthorize("hasRole('SALES_MANAGER')")
public class SalesPricingController {

    private final SalesPricingService service;

    public SalesPricingController(SalesPricingService service) {
        this.service = service;
    }

    /** GET /api/admin/sales/products: every product customers can see, with price and discount. */
    @GetMapping
    public List<SalesProductRow> products() {
        return service.products();
    }

    /** PATCH /api/admin/sales/products/7/price {"price": 899.90}: a new price for one product. */
    @PatchMapping("/{productId}/price")
    public SalesProductRow changePrice(@PathVariable long productId, @Valid @RequestBody PriceChangeRequest request) {
        return service.changePrice(productId, request.price());
    }

    /**
     * POST /api/admin/sales/products/discount {"productIds": [7, 9], "discountRate": 20}: the same
     * discount on all selected products; 0 removes it. Returns the changed products.
     */
    @PostMapping("/discount")
    public List<SalesProductRow> applyDiscount(@Valid @RequestBody DiscountRequest request) {
        return service.applyDiscount(request.productIds(), request.discountRate());
    }
}
