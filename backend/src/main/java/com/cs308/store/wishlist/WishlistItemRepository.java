package com.cs308.store.wishlist;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.cs308.store.catalog.Product;

public interface WishlistItemRepository extends JpaRepository<WishlistItem, WishlistItemId> {

    /** The saved products, last added first. Products removed from the shop are left out. */
    @Query("""
            SELECT p FROM WishlistItem w JOIN Product p ON p.id = w.productId
            WHERE w.userId = :userId AND p.active = true
            ORDER BY w.addedAt DESC, w.productId DESC
            """)
    List<Product> findProducts(@Param("userId") Long userId);

    /** Everyone who saved the product, for the discount email (SCRUM-69). */
    @Query("""
            SELECT new com.cs308.store.wishlist.WishlistCustomer(u.fullName, u.email)
            FROM WishlistItem w JOIN User u ON u.id = w.userId
            WHERE w.productId = :productId
            ORDER BY u.id
            """)
    List<WishlistCustomer> findCustomers(@Param("productId") Long productId);

    /**
     * Saves a product unless it is already saved. One statement, so two requests at the same
     * moment (a double click, two open tabs) cannot fail on the primary key.
     */
    @Modifying
    @Query(value = """
            INSERT INTO wishlist_items (user_id, product_id) VALUES (:userId, :productId)
            ON CONFLICT DO NOTHING
            """, nativeQuery = true)
    void addIfMissing(@Param("userId") Long userId, @Param("productId") Long productId);

    /** Does nothing if the product is not in the wishlist. */
    @Modifying
    @Query("DELETE FROM WishlistItem w WHERE w.userId = :userId AND w.productId = :productId")
    void remove(@Param("userId") Long userId, @Param("productId") Long productId);
}
