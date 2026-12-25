package com.cs308.store.catalog;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductRepository extends JpaRepository<Product, Long> {

    String SEARCH_MATCH = """
            p.active = true AND (
                lower(cast(function('translate', p.name, 'ÇĞİIÖŞÜı', 'çğiiöşüi') as String))
                    LIKE :pattern ESCAPE '!'
                OR EXISTS (SELECT d FROM ProductDetails d WHERE d.productId = p.id
                    AND lower(cast(function('translate', d.description, 'ÇĞİIÖŞÜı', 'çğiiöşüi') as String))
                        LIKE :pattern ESCAPE '!'))
            """;


    String FILTER_MATCH = """
            (:allCategories = true OR p.category.id IN :categoryIds)
            AND p.finalPrice >= :minPrice AND p.finalPrice <= :maxPrice
            AND ((:anySize = true AND :anyColor = true) OR EXISTS (SELECT v FROM ProductVariant v
                WHERE v.productId = p.id
                AND (:anySize = true OR v.size IN :sizes)
                AND (:anyColor = true OR v.color IN :colors)))
            AND """;

    @Query(value = "SELECT p FROM Product p WHERE " + FILTER_MATCH + " " + SEARCH_MATCH,
            countQuery = "SELECT count(p) FROM Product p WHERE " + FILTER_MATCH + " " + SEARCH_MATCH)
    Page<Product> filter(@Param("pattern") String pattern,
            @Param("allCategories") boolean allCategories, @Param("categoryIds") Collection<Long> categoryIds,
            @Param("anySize") boolean anySize, @Param("sizes") Collection<String> sizes,
            @Param("anyColor") boolean anyColor, @Param("colors") Collection<String> colors,
            @Param("minPrice") BigDecimal minPrice, @Param("maxPrice") BigDecimal maxPrice, Pageable pageable);


    Page<Product> findByActiveTrue(Pageable pageable);

    Page<Product> findByActiveTrueAndCategoryIdIn(Collection<Long> categoryIds, Pageable pageable);

    @Query(value = "SELECT p FROM Product p WHERE " + SEARCH_MATCH,
            countQuery = "SELECT count(p) FROM Product p WHERE " + SEARCH_MATCH)
    Page<Product> search(@Param("pattern") String pattern, Pageable pageable);

    @Query(value = "SELECT p FROM Product p WHERE p.category.id IN :categoryIds AND " + SEARCH_MATCH,
            countQuery = "SELECT count(p) FROM Product p WHERE p.category.id IN :categoryIds AND " + SEARCH_MATCH)
    Page<Product> searchInCategories(@Param("pattern") String pattern,
            @Param("categoryIds") Collection<Long> categoryIds, Pageable pageable);

    Optional<Product> findBySlugAndActiveTrue(String slug);

    boolean existsByIdAndActiveTrue(Long id);

 
    @Query(value = "SELECT id FROM products WHERE id = :id AND is_active FOR UPDATE", nativeQuery = true)
    Optional<Long> lockActiveProduct(@Param("id") Long id);
}
