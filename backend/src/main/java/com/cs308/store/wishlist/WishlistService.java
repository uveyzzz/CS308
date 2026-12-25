package com.cs308.store.wishlist;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.catalog.ProductRepository;
import com.cs308.store.catalog.ProductSummary;
import com.cs308.store.common.NotFoundException;

/** The products a customer saved for later (SCRUM-64). */
@Service
public class WishlistService {

    private final WishlistItemRepository wishlistItems;
    private final ProductRepository products;

    public WishlistService(WishlistItemRepository wishlistItems, ProductRepository products) {
        this.wishlistItems = wishlistItems;
        this.products = products;
    }

    /** Current prices and stock, in the same shape as the product listings. */
    @Transactional(readOnly = true)
    public List<ProductSummary> get(long userId) {
        return wishlistItems.findProducts(userId).stream().map(ProductSummary::from).toList();
    }

    /**
     * Saves a product; saving it again changes nothing. An out-of-stock product can be saved,
     * one that does not exist or was removed from the shop is a 404.
     */
    @Transactional
    public void add(long userId, long productId) {
        if (!products.existsByIdAndActiveTrue(productId)) {
            throw new NotFoundException("Product not found");
        }
        wishlistItems.addIfMissing(userId, productId);
    }

    @Transactional
    public void remove(long userId, long productId) {
        wishlistItems.remove(userId, productId);
    }
}
