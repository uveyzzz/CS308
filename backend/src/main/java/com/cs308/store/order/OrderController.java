package com.cs308.store.order;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;

/**
 * Orders of the logged-in customer. SecurityConfig lets only customers place and cancel orders.
 * The customer always comes from the token, never from the request body.
 */
@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    /**
     * POST /api/orders: 201 with the new order, 402 when the bank declines the payment,
     * 404 for an unknown variant, 409 when stock runs out.
     */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OrderResponse place(@AuthenticationPrincipal Long userId, @Valid @RequestBody PlaceOrderRequest request) {
        return orderService.place(userId, request);
    }

    /**
     * POST /api/orders/5/cancel (SCRUM-61): cancels the order and refunds the card. 200 with the new
     * status, 404 if the customer has no such order, 409 if it is already in transit, delivered or cancelled.
     */
    @PostMapping("/{orderId}/cancel")
    public OrderStatusResponse cancel(@AuthenticationPrincipal Long userId, @PathVariable long orderId) {
        return orderService.cancel(userId, orderId);
    }
}
