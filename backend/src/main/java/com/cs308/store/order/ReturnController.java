package com.cs308.store.order;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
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

    public ReturnController(ReturnService returnService) {
        this.returnService = returnService;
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
}
