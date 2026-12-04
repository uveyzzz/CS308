package com.cs308.store.order;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.cs308.store.common.PageResponse;

/**
 * The logged-in customer's order history (requirement 3, SCRUM-39). SecurityConfig also limits
 * GET /api/orders/** to customers. There is no user id parameter: the customer always comes from
 * the token, so nobody can list someone else's orders.
 */
@RestController
@RequestMapping("/api/orders")
@PreAuthorize("hasRole('CUSTOMER')")
public class OrderHistoryController {

    private final OrderHistoryService orderHistoryService;

    public OrderHistoryController(OrderHistoryService orderHistoryService) {
        this.orderHistoryService = orderHistoryService;
    }

    /** GET /api/orders/mine?page=0&size=10: newest first, with the lines of each order. */
    @GetMapping("/mine")
    public PageResponse<OrderSummary> mine(@AuthenticationPrincipal Long userId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
        return orderHistoryService.mine(userId, page, size);
    }
}
