package com.cs308.store.catalog;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/**
 * The product manager's queries on categories (SCRUM-65). CategoryRepository serves the shop and
 * sees only active categories; these see removed ones too.
 */
public interface CategoryAdminRepository extends Repository<Category, Long> {

    @Query("""
            SELECT new com.cs308.store.catalog.AdminCategoryRow(c.id, c.name, c.slug, p.id, c.active)
            FROM Category c LEFT JOIN c.parent p
            ORDER BY c.name
            """)
    List<AdminCategoryRow> findAllRows();

    Optional<Category> findById(Long id);

    <S extends Category> S save(S category);

    boolean existsBySlug(String slug);

    boolean existsByParentIdAndActiveTrue(Long parentId);

    /**
     * True if the parent already has a child with this name, ignoring case. Removed children count
     * too, because the table's unique (parent_id, name) rule still holds for them.
     *
     * @param parentId null means among the top-level categories
     */
    @Query("""
            SELECT CASE WHEN count(c) > 0 THEN true ELSE false END
            FROM Category c LEFT JOIN c.parent p
            WHERE lower(c.name) = lower(:name)
              AND ((:parentId IS NULL AND p IS NULL) OR p.id = :parentId)
            """)
    boolean nameTaken(@Param("name") String name, @Param("parentId") Long parentId);
}
