package com.cs308.store.order;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.cs308.store.common.PageResponse;

import jakarta.validation.Valid;

/**
 * Delivery list and order status for product managers (SCRUM-40). The paths are under
 * /api/admin/products, which SecurityConfig also limits to PRODUCT_MANAGER, so a forgotten
 * annotation cannot open them.
 */
@RestController
@RequestMapping("/api/admin/products")
@PreAuthorize("hasRole('PRODUCT_MANAGER')")
public class DeliveryController {

    private final DeliveryService deliveryService;

    public DeliveryController(DeliveryService deliveryService) {
        this.deliveryService = deliveryService;
    }

    /** GET /api/admin/products/deliveries?completed=false: oldest first; leave completed out for both. */
    @GetMapping("/deliveries")
    public PageResponse<DeliveryRow> deliveries(@RequestParam(required = false) Boolean completed,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return deliveryService.deliveries(completed, page, size);
    }

    /** PATCH /api/admin/products/orders/5/status with {"status": "IN_TRANSIT"}: 409 if not the next step. */
    @PatchMapping("/orders/{orderId}/status")
    public OrderStatusResponse changeStatus(@PathVariable long orderId,
            @Valid @RequestBody StatusChangeRequest request) {
        return OrderStatusResponse.from(deliveryService.changeStatus(orderId, request.status()));
    }
}
