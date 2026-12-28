package com.cs308.store.chat;

import java.util.List;

import com.cs308.store.cart.CartLine;
import com.cs308.store.catalog.ProductSummary;
import com.cs308.store.order.OrderSummary;

/**
 * What the support agent sees about the customer of a chat (requirement 13): the profile, the
 * cart, the latest orders with their delivery status and the wishlist. Never the password, the
 * tax ID or card details.
 */
public record CustomerDetails(Profile profile, List<CartLine> cart, List<OrderSummary> orders,
        List<ProductSummary> wishlist) {

    public record Profile(Long id, String fullName, String email, String homeAddress, String billingAddress) {
    }
}
