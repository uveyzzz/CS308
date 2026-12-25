package com.cs308.store.catalog;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/**
 * The sales manager's queries on prices and discounts (SCRUM-62). Only products customers can see
 * are listed and changed. The new price and discount are written with an UPDATE, so the database
 * recalculates final_price (a GENERATED column) and the change is visible everywhere at once:
 * product list, product page, cart and checkout all read final_price.
 */
public interface ProductPricingRepository extends Repository<Product, Long> {

    /** Every active product with its category, by name. */
    @Query("SELECT p FROM Product p JOIN FETCH p.category WHERE p.active = true ORDER BY p.name")
    List<Product> findActiveWithCategory();

    /** The active products among the given ids, with their categories. */
    @Query("SELECT p FROM Product p JOIN FETCH p.category WHERE p.active = true AND p.id IN :ids ORDER BY p.name")
    List<Product> findActiveByIds(@Param("ids") Collection<Long> ids);

    /** Sets a new price. clearAutomatically makes the next read see the recalculated final_price. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("UPDATE Product p SET p.price = :price WHERE p.id = :id AND p.active = true")
    int updatePrice(@Param("id") Long id, @Param("price") BigDecimal price);

    /** Sets the same discount rate (in %) on all given products; 0 removes the discount. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("UPDATE Product p SET p.discountRate = :rate WHERE p.active = true AND p.id IN :ids")
    int updateDiscountRate(@Param("ids") Collection<Long> ids, @Param("rate") BigDecimal rate);
}
