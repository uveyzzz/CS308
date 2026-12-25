package com.cs308.store.wishlist;

import java.io.Serializable;
import java.util.Objects;

/** The primary key of a wishlist row: one user and one product. */
public class WishlistItemId implements Serializable {

    private Long userId;
    private Long productId;

    /** JPA needs an empty constructor. */
    protected WishlistItemId() {
    }

    public WishlistItemId(Long userId, Long productId) {
        this.userId = userId;
        this.productId = productId;
    }

    @Override
    public boolean equals(Object other) {
        return other instanceof WishlistItemId id && Objects.equals(userId, id.userId)
                && Objects.equals(productId, id.productId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(userId, productId);
    }
}
