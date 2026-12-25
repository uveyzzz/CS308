package com.cs308.store.catalog;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

/**
 * The product manager's queries on products (SCRUM-65). ProductRepository serves customers and
 * always hides removed products; these queries see every product. Keeping them apart means a
 * customer query can never show a removed product by mistake.
 */
public interface ProductAdminRepository extends Repository<Product, Long> {

    /** Every product with its category in one query, active ones first. */
    @Query("SELECT p FROM Product p JOIN FETCH p.category ORDER BY p.active DESC, p.name")
    List<Product> findAllWithCategory();

    Optional<Product> findById(Long id);

    <S extends Product> S save(S product);

    boolean existsBySlug(String slug);

    /** True if the category still holds a product customers can see. */
    boolean existsByCategoryIdAndActiveTrue(Long categoryId);
}
