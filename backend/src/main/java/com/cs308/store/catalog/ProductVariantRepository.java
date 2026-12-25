package com.cs308.store.catalog;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductVariantRepository extends JpaRepository<ProductVariant, Long> {

    List<ProductVariant> findByProductIdOrderByIdAsc(Long productId);

    /** Price, cost and names of the given variants in one query, for placing an order (SCRUM-26). */
    @Query(value = """
            SELECT v.id                                      AS "variantId",
                   p.id                                      AS "productId",
                   p.name                                    AS "productName",
                   v.size                                    AS "size",
                   v.color                                   AS "color",
                   p.final_price                             AS "unitPrice",
                   p.discount_rate                           AS "discountRate",
                   COALESCE(pc.cost, ROUND(p.price * 0.5, 2)) AS "unitCost",
                   p.is_active                               AS "active"
            FROM product_variants v
            JOIN products p ON p.id = v.product_id
            LEFT JOIN product_costs pc ON pc.product_id = p.id
            WHERE v.id IN (:ids)
            """, nativeQuery = true)
    List<OrderableVariant> findOrderable(@Param("ids") Collection<Long> ids);

    /**
     * Takes quantity items out of stock in one statement, only if that many are left (requirements 3, 18).
     * The database checks and changes the row in one step, so two customers buying the last item
     * at the same time cannot both succeed: the second one updates 0 rows.
     *
     * @return 1 if the stock was decreased, 0 if there was not enough
     */
    @Modifying
    @Query(value = """
            UPDATE product_variants
            SET stock_quantity = stock_quantity - :quantity
            WHERE id = :id AND stock_quantity >= :quantity
            """, nativeQuery = true)
    int decreaseStock(@Param("id") Long id, @Param("quantity") int quantity);

    /**
     * Adds the quantity sold to the product's sales count, which the "Popular" sort uses
     * (requirement 7, SCRUM-47). Called inside the order's transaction, so a failed order undoes it.
     */
    @Modifying
    @Query(value = """
            UPDATE products
            SET sales_count = sales_count + :quantity
            WHERE id = :productId
            """, nativeQuery = true)
    int increaseSalesCount(@Param("productId") Long productId, @Param("quantity") int quantity);

    /**
     * Puts the items of a cancelled order back in stock (SCRUM-61). The database adds to the current
     * value in one statement, so an order placed at the same time cannot be overwritten.
     */
    @Modifying
    @Query(value = """
            UPDATE product_variants
            SET stock_quantity = stock_quantity + :quantity
            WHERE id = :id
            """, nativeQuery = true)
    int increaseStock(@Param("id") Long id, @Param("quantity") int quantity);

    /** Takes a cancelled order's items off the product's sales count again, never below 0 (SCRUM-61). */
    @Modifying
    @Query(value = """
            UPDATE products
            SET sales_count = GREATEST(sales_count - :quantity, 0)
            WHERE id = :productId
            """, nativeQuery = true)
    int decreaseSalesCount(@Param("productId") Long productId, @Param("quantity") int quantity);

    /** [size, colour] pairs of active products. */
    @Query("SELECT DISTINCT v.size, v.color FROM ProductVariant v, Product p "
            + "WHERE p.id = v.productId AND p.active = true")
    List<Object[]> findOptions();

    @Query("SELECT DISTINCT v.size, v.color FROM ProductVariant v, Product p "
            + "WHERE p.id = v.productId AND p.active = true AND p.category.id IN :categoryIds")
    List<Object[]> findOptionsInCategories(@Param("categoryIds") Collection<Long> categoryIds);
}
