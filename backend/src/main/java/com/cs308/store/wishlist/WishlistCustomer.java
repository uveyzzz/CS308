package com.cs308.store.wishlist;

/** Who gets the discount email: a customer with the product in their wishlist (SCRUM-69). */
public record WishlistCustomer(String fullName, String email) {
}
