package com.cs308.store.wishlist;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

/**
 * A row of the wishlist_items table: one product a customer saved. Rows are written by
 * {@link WishlistItemRepository#addIfMissing}, so this class has no setters.
 */
@Entity
@Table(name = "wishlist_items")
@IdClass(WishlistItemId.class)
public class WishlistItem {

    @Id
    private Long userId;

    @Id
    private Long productId;

    @Column(nullable = false, updatable = false)
    private Instant addedAt;

    /** JPA needs an empty constructor. */
    protected WishlistItem() {
    }
}
