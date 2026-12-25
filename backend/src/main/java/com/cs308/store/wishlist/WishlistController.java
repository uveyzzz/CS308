package com.cs308.store.wishlist;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.cs308.store.catalog.ProductSummary;

/**
 * The logged-in customer's wishlist. SecurityConfig lets only customers in, and the user always
 * comes from the token, so nobody can read or change another customer's wishlist.
 */
@RestController
@RequestMapping("/api/wishlist")
public class WishlistController {

    private final WishlistService wishlistService;

    public WishlistController(WishlistService wishlistService) {
        this.wishlistService = wishlistService;
    }

    @GetMapping
    public List<ProductSummary> get(@AuthenticationPrincipal Long userId) {
        return wishlistService.get(userId);
    }

    /** PUT, not POST: sending it twice has the same result as sending it once. */
    @PutMapping("/{productId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void add(@AuthenticationPrincipal Long userId, @PathVariable long productId) {
        wishlistService.add(userId, productId);
    }

    @DeleteMapping("/{productId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@AuthenticationPrincipal Long userId, @PathVariable long productId) {
        wishlistService.remove(userId, productId);
    }
}
